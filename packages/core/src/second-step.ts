import {
  AuthEngineError,
  type Client,
  type Enrolment,
  type PendingSignIn,
  type SignInResult,
} from './client.js';
import { secondsBetweenCodes } from './code-flow.js';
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
  | { kind: 'invalid_email' }
  | { kind: 'invalid_phone' }
  | { kind: 'phone_not_allowed' }
  /** The account has the address or the number already. */
  | { kind: 'identifier_held' }
  /** Without `seconds`, auth-engine gave no time to try again at. */
  | { kind: 'sms_limit'; seconds?: number }
  | { kind: 'wait'; seconds: number }
  | { kind: 'unreachable' }
  | { kind: 'not_available' };

export type SecondStepState =
  | { step: 'second_factor'; method: 'app' | 'recovery'; busy: boolean; error?: SecondStepError }
  /** Without `enrolment`, it is on its way, or `error` says why there is none. */
  | { step: 'enrolment'; enrolment?: Enrolment; busy: boolean; error?: SecondStepError }
  /** Shown once. Nothing but `proceed()` leaves this step. */
  | { step: 'recovery_codes'; codes: readonly string[] }
  /**
   * An email address or a phone number that the account lacks. With `sent`, a code was asked for
   * it, and whether one was sent auth-engine does not say.
   */
  | {
      step: 'identifier';
      kind: IdentifierKind;
      busy: boolean;
      /** `again` is when another code may be asked for, in milliseconds since the epoch. */
      sent?: { value: string; again: number };
      error?: SecondStepError;
    }
  /** A step that this library does not have. */
  | { step: 'unsupported' }
  | { step: 'signed_in' }
  /** The Pending Sign-in has ended for certain: the person begins again. */
  | { step: 'ended' };

export type IdentifierKind = NonNullable<PendingSignIn['missing_identifier_kinds']>[number];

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
 * it or with the clock of the person's machine, which may be wrong by hours. `date` is the clock
 * that the wait for another code is counted on, in milliseconds since the epoch.
 */
export function createSecondStepFlow(
  client: Client,
  pending: PendingSignIn,
  language: Language,
  now: () => number = () => performance.now(),
  date: () => number = Date.now,
) {
  const given = now();
  let token = pending.pending_sign_in_token;
  let refused = 0;
  let started = false;
  let afterCodes: SignInResult | undefined;
  /** The Claim that the code on its way is for. */
  let identifierId = '';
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
  const stepFor = ({ requires, missing_identifier_kinds }: PendingSignIn): SecondStepState => {
    if (requires === 'second_factor') {
      return { step: 'second_factor', method: 'app', busy: false };
    }
    if (requires === 'enrolment') return { step: 'enrolment', busy: false };
    const kind = missing_identifier_kinds?.[0];
    if (requires === 'identifier' && (kind === 'email' || kind === 'phone')) {
      return { step: 'identifier', kind, busy: false };
    }
    release();
    return { step: 'unsupported' };
  };
  const follow = (result: SignInResult) => {
    if (result.status === 'signed_in') return finish('signed_in');
    token = result.pending.pending_sign_in_token;
    const next = stepFor(result.pending);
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

  const identifierError = (error: unknown): SecondStepError => {
    const code = codeOf(error);
    if (code === 'invalid_email' || code === 'identifier_held') return { kind: code };
    if (code === 'invalid_code') return { kind: 'wrong_code' };
    const known = signInError(error);
    switch (known.kind) {
      case 'wait':
      case 'unreachable':
      case 'invalid_phone':
      case 'phone_not_allowed':
      case 'sms_limit':
        return known;
      default:
        return { kind: 'not_available' };
    }
  };

  type Identifying = Extract<SecondStepState, { step: 'identifier' }>;

  /** Asks for a code, the first or another. */
  const ask = async ({ kind, sent: before }: Identifying, value: string) => {
    const same = { step: 'identifier', kind } as const;
    become({ ...same, busy: true, ...(before ? { sent: before } : {}) });
    try {
      identifierId = await client.addIdentifier({
        pending_sign_in_token: token,
        ...(kind === 'email' ? { email: value } : { phone: value }),
        language,
      });
      const again = date() + secondsBetweenCodes * 1000;
      become({ ...same, busy: false, sent: { value, again } });
    } catch (cause) {
      // Here it says nothing but that the token is of no more use.
      if (codeOf(cause) === 'invalid_credentials') return finish('ended');
      const error = identifierError(cause);
      // What is said of the address is said under its field, so the person goes back to it.
      const ofAddress = [
        'invalid_email',
        'invalid_phone',
        'phone_not_allowed',
        'identifier_held',
      ].includes(error.kind);
      const sent =
        before && error.kind === 'wait'
          ? { value: before.value, again: date() + error.seconds * 1000 }
          : ofAddress
            ? undefined
            : before;
      become({ ...same, busy: false, error, ...(sent ? { sent } : {}) });
    }
  };

  const verify = async (
    { kind, sent }: Required<Pick<Identifying, 'kind' | 'sent'>>,
    code: string,
  ) => {
    const same = { step: 'identifier', kind, sent } as const;
    become({ ...same, busy: true });
    try {
      follow(
        await client.verifyIdentifier(identifierId, {
          pending_sign_in_token: token,
          code,
          language,
        }),
      );
    } catch (cause) {
      if (codeOf(cause) === 'invalid_credentials') return finish('ended');
      become({ ...same, busy: false, error: identifierError(cause) });
    }
  };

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

  state = stepFor(pending);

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
    /** Has a code sent to the address or number that is missing, also to send another. */
    async askCode(value: string) {
      if (state.step !== 'identifier' || state.busy) return;
      if (lapsed()) return finish('ended');
      await ask(state, value);
    },
    /** For another address or number than the one a code was asked for. */
    changeIdentifier() {
      if (state.step === 'identifier' && !state.busy) {
        become({ step: 'identifier', kind: state.kind, busy: false });
      }
    },
    async submitCode(code: string) {
      const current = state;
      if (current.step === 'identifier') {
        if (current.busy || !current.sent) return;
        if (lapsed()) return finish('ended');
        return verify({ kind: current.kind, sent: current.sent }, code);
      }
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
