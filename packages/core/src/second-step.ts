import {
  AuthEngineError,
  type Client,
  type Enrolment,
  type PendingSignIn,
  type SignInResult,
} from './client.js';
import { signInError } from './flow.js';
import type { Language } from './messages.js';

// Every platform has it, and this package takes the types of none.
declare const performance: { now(): number };

/** Why the last attempt did not go on. */
export type SecondStepError =
  /** At the second step auth-engine does not tell a wrong code from an ended Pending Sign-in. */
  | { kind: 'code_refused' }
  /** The first code of an Enrolment, which is told apart from everything else. */
  | { kind: 'wrong_code' }
  | { kind: 'enrolment_expired' }
  | { kind: 'wait'; seconds: number }
  | { kind: 'unreachable' }
  | { kind: 'not_available' };

export type SecondStepState =
  | { step: 'second_factor'; method: 'app' | 'recovery'; busy: boolean; error?: SecondStepError }
  /** Without `enrolment`, it is on its way, or `error` says why there is none. */
  | { step: 'enrolment'; enrolment?: Enrolment; busy: boolean; error?: SecondStepError }
  /** Shown once. Nothing but `proceed()` leaves this step. */
  | { step: 'recovery_codes'; codes: readonly string[] }
  /** A step that this library does not have. */
  | { step: 'unsupported' }
  | { step: 'signed_in' }
  /** The Pending Sign-in has ended for certain: the person begins again. */
  | { step: 'ended' };

/** How long a Pending Sign-in lives, by the contract of auth-engine. */
const lifetime = 10 * 60_000;
/** The wrong codes that end one. */
const guesses = 5;

/** What, at either call of an Enrolment, is said of the token or is mended by signing in again. */
const ends = ['invalid_credentials', 'second_factor_disabled', 'second_factor_exists'];

/**
 * What every way in goes on to with a Pending Sign-in, as a state machine that a framework draws.
 * It takes the token over, and empties it in `pending` once it is not needed any more.
 *
 * `now` is a clock that only goes forward, in milliseconds. `expires_at` is never compared with
 * it or with the clock of the person's machine, which may be wrong by hours.
 */
export function createSecondStepFlow(
  client: Client,
  pending: PendingSignIn,
  language: Language,
  now: () => number = () => performance.now(),
) {
  const given = now();
  let token = pending.pending_sign_in_token;
  let refused = 0;
  let started = false;
  let afterCodes: SignInResult | undefined;
  const listeners = new Set<() => void>();
  let state: SecondStepState;

  const become = (next: SecondStepState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const release = () => {
    token = '';
    pending.pending_sign_in_token = '';
  };
  const finish = (step: 'ended' | 'unsupported' | 'signed_in') => {
    release();
    become({ step });
  };
  const stepFor = (requires: string): SecondStepState => {
    if (requires === 'second_factor') {
      return { step: 'second_factor', method: 'app', busy: false };
    }
    if (requires === 'enrolment') return { step: 'enrolment', busy: false };
    release();
    return { step: 'unsupported' };
  };
  const follow = (result: SignInResult) => {
    if (result.status === 'signed_in') return finish('signed_in');
    token = result.pending.pending_sign_in_token;
    const next = stepFor(result.pending.requires);
    if (next.step === 'unsupported') result.pending.pending_sign_in_token = '';
    become(next);
  };
  const lapsed = () => now() - given >= lifetime;

  const plainError = (error: unknown): SecondStepError => {
    const { kind, ...rest } = signInError(error);
    return kind === 'wait' || kind === 'unreachable'
      ? ({ kind, ...rest } as SecondStepError)
      : { kind: 'not_available' };
  };
  const codeOf = (error: unknown) => (error instanceof AuthEngineError ? error.code : undefined);

  const enrol = async () => {
    if (lapsed()) return finish('ended');
    started = true;
    become({ step: 'enrolment', busy: true });
    try {
      const enrolment = await client.startEnrolment(token);
      become({ step: 'enrolment', busy: false, enrolment });
    } catch (error) {
      if (ends.includes(codeOf(error) ?? '')) return finish('ended');
      become({ step: 'enrolment', busy: false, error: plainError(error) });
    }
  };

  const answerCode = async (method: 'app' | 'recovery', code: string) => {
    become({ step: 'second_factor', method, busy: true });
    try {
      follow(
        await client.signIn({
          pending_sign_in_token: token,
          ...(method === 'app' ? { totp_code: code } : { recovery_code: code }),
        }),
      );
    } catch (error) {
      const wrong = codeOf(error) === 'invalid_credentials';
      // The fifth refusal: either five codes were wrong, or it had ended before.
      if (wrong && (++refused >= guesses || lapsed())) return finish('ended');
      become({
        step: 'second_factor',
        method,
        busy: false,
        error: wrong ? { kind: 'code_refused' } : plainError(error),
      });
    }
  };

  const confirm = async (enrolment: Enrolment, code: string) => {
    become({ step: 'enrolment', enrolment, busy: true });
    try {
      const { recoveryCodes, next } = await client.confirmEnrolment({
        pending_sign_in_token: token,
        totp_code: code,
        language,
      });
      afterCodes = next;
      // Only a missing Identifier needs the token after the codes.
      if (next.status === 'signed_in' || next.pending.requires !== 'identifier') release();
      become({ step: 'recovery_codes', codes: recoveryCodes });
    } catch (error) {
      const refusal = codeOf(error);
      if (ends.includes(refusal ?? '')) return finish('ended');
      if (refusal === 'no_enrolment') {
        return become({ step: 'enrolment', busy: false, error: { kind: 'enrolment_expired' } });
      }
      become({
        step: 'enrolment',
        enrolment,
        busy: false,
        error: refusal === 'invalid_code' ? { kind: 'wrong_code' } : plainError(error),
      });
    }
  };

  state = stepFor(pending.requires);

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /**
     * Starts the Enrolment, once: starting it again would end the one whose QR code is shown.
     * A framework may call this as often as it likes.
     */
    async start() {
      if (state.step === 'enrolment' && !started) await enrol();
    },
    /** A new QR code, when the person asks for one. */
    async restartEnrolment() {
      if (state.step === 'enrolment' && !state.busy) await enrol();
    },
    useMethod(method: 'app' | 'recovery') {
      if (state.step === 'second_factor' && !state.busy) {
        become({ step: 'second_factor', method, busy: false });
      }
    },
    async submitCode(code: string) {
      const current = state;
      if (current.step !== 'second_factor' && current.step !== 'enrolment') return;
      if (current.busy) return;
      if (lapsed()) return finish('ended');
      if (current.step === 'second_factor') await answerCode(current.method, code);
      else if (current.enrolment) await confirm(current.enrolment, code);
    },
    /** "Continue", after the Recovery Codes. */
    proceed() {
      if (state.step !== 'recovery_codes' || !afterCodes) return;
      const next = afterCodes;
      afterCodes = undefined;
      follow(next);
    },
  };
}

export type SecondStepFlow = ReturnType<typeof createSecondStepFlow>;
