import { AuthEngineError, type Client, type PendingSignIn } from './client.js';
import { codeSteps, type CodeError, type SentCode } from './code-flow.js';

/** Why the last attempt did not sign the person in. */
export type SignInError =
  | { kind: 'wrong_credentials' }
  | { kind: 'wait'; seconds: number }
  | { kind: 'unreachable' }
  | { kind: 'not_available' }
  | CodeError
  /** The Pending Sign-in ended before a second step finished it. */
  | { kind: 'ended' };

export type SignInState =
  /** `sent` is there once a code was asked for, until the screen for it is left. */
  | { status: 'ready'; error?: SignInError; sent?: SentCode }
  | { status: 'submitting'; sent?: SentCode }
  /** The first step passed and no Session has started. `pending.requires` says what is next. */
  | { status: 'pending'; pending: PendingSignIn }
  | { status: 'signed_in'; sent?: SentCode };

export function signInError(error: unknown): SignInError {
  if (!(error instanceof AuthEngineError)) return { kind: 'not_available' };
  switch (error.code) {
    case 'invalid_credentials':
      return { kind: 'wrong_credentials' };
    case 'rate_limited':
      return { kind: 'wait', seconds: error.retryAfter ?? 30 };
    case 'invalid_phone':
      return { kind: 'invalid_phone' };
    case 'phone_not_allowed':
      return { kind: 'phone_not_allowed' };
    case 'sms_limit_reached':
      return error.retryAfter === undefined
        ? { kind: 'sms_limit' }
        : { kind: 'sms_limit', seconds: error.retryAfter };
    case 'unreachable':
    case 'unavailable':
      return { kind: 'unreachable' };
    default:
      return { kind: 'not_available' };
  }
}

/** The sign-in of one person on one page, as a state machine that a framework draws. */
export function createSignInFlow(
  client: Client,
  initialError?: SignInError,
  now: () => number = Date.now,
) {
  let state: SignInState = initialError
    ? { status: 'ready', error: initialError }
    : { status: 'ready' };
  const listeners = new Set<() => void>();
  const become = (next: SignInState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  return {
    ...codeSteps(client, now, () => state, become),
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Gives up a Pending Sign-in and shows the first step again. */
    restart(error?: SignInError) {
      if (state.status !== 'pending') return;
      become(error ? { status: 'ready', error } : { status: 'ready' });
    },
    async submitPassword({ email, password }: { email: string; password: string }) {
      if (state.status !== 'ready') return;
      become({ status: 'submitting' });
      try {
        const result = await client.signIn({ email, password });
        become(result.status === 'pending' ? result : { status: 'signed_in' });
      } catch (error) {
        become({ status: 'ready', error: signInError(error) });
      }
    },
  };
}

export type SignInFlow = ReturnType<typeof createSignInFlow>;
