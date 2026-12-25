import { AuthEngineError, type Client, type PendingSignIn, type SignInOptions } from './client.js';
import { secondsBetweenCodes, type Destination, type SentCode } from './code-flow.js';
import { signInError } from './flow.js';
import type { Language } from './messages.js';
import { isPasswordRefusal, type PasswordRefusal } from './new-password.js';
import type { SignInLink } from './sign-in-link.js';

/** Why the last attempt did not go on. */
export type SignUpError =
  /** Told only where the Tenant turned its protection against enumeration off. */
  | { kind: 'identifier_taken' }
  | { kind: 'invalid_email' }
  | { kind: 'invalid_phone' }
  | { kind: 'phone_not_allowed' }
  | { kind: PasswordRefusal }
  | { kind: 'wrong_code' }
  | { kind: 'broken_link' }
  /** Without `seconds`, auth-engine gave no time to try again at. */
  | { kind: 'sms_limit'; seconds?: number }
  | { kind: 'wait'; seconds: number }
  | { kind: 'unreachable' }
  | { kind: 'not_available' };

export type SignUpState =
  /** `sent` is there once a code was asked for, until the screen for it is left. */
  | { status: 'ready'; error?: SignUpError; sent?: SentCode }
  | { status: 'submitting'; sent?: SentCode }
  /** The address or number is proved and no Session has started. */
  | { status: 'pending'; pending: PendingSignIn }
  | { status: 'signed_in'; sent?: SentCode }
  /** Sign-up was closed while the page was open. */
  | { status: 'closed' };

/** What a sign-up page offers. */
export interface SignUpWays {
  /** Whether anybody may register. */
  open: boolean;
  /** An email address with a password. */
  email: boolean;
  /** An email address without one. */
  passwordless: boolean;
  /** A phone number, which never has a password. */
  phone: boolean;
  minPasswordLength: number;
}

export function signUpWays(options: SignInOptions): SignUpWays {
  const email = options.identifier_kinds.includes('email');
  return {
    open: options.sign_up === 'open',
    email,
    passwordless: email && options.email_code_sign_in === 'enabled',
    phone: options.identifier_kinds.includes('phone'),
    minPasswordLength: options.min_password_length,
  };
}

const signUpError = (error: unknown): SignUpError => {
  const code = error instanceof AuthEngineError ? error.code : '';
  if (code === 'identifier_taken' || code === 'invalid_email' || isPasswordRefusal(code)) {
    return { kind: code };
  }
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

/** The registration of one person on one page, as a state machine that a framework draws. */
export function createSignUpFlow(
  client: Client,
  initialError?: SignUpError,
  now: () => number = Date.now,
) {
  let state: SignUpState = initialError
    ? { status: 'ready', error: initialError }
    : { status: 'ready' };
  /** Names the registration that the code is for. Kept here, in memory, and nowhere else. */
  let challengeId = '';
  const listeners = new Set<() => void>();
  const become = (next: SignUpState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const kindOf = (to: Destination) => ('email' in to ? 'email' : 'phone');
  const after = (seconds: number) => now() + seconds * 1000;

  /**
   * One request, when none is on its way. A refusal leaves the screen as it was, with the error
   * on it, unless sign-up is closed.
   */
  const attempt = async (
    request: (sent: SentCode | undefined) => Promise<SignUpState>,
    errorOf: (error: unknown) => SignUpError = signUpError,
    /** Whether this asks for a code again, so that a wait is one for another code. */
    asking = false,
  ) => {
    if (state.status !== 'ready') return;
    const { sent } = state;
    become({ status: 'submitting', ...(sent ? { sent } : {}) });
    try {
      become(await request(sent));
    } catch (cause) {
      if (cause instanceof AuthEngineError && cause.code === 'registration_closed') {
        return become({ status: 'closed' });
      }
      const error = errorOf(cause);
      // After a wait for another code, the countdown says when. Other limits are not about that.
      const kept =
        asking && sent && error.kind === 'wait' ? { ...sent, again: after(error.seconds) } : sent;
      become({ status: 'ready', error, ...(kept ? { sent: kept } : {}) });
    }
  };

  const refusedAs = (kind: 'wrong_code' | 'broken_link') => (error: unknown) =>
    error instanceof AuthEngineError && error.code === 'invalid_code'
      ? { kind }
      : signUpError(error);

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Without a password for a phone number, or where the person chose to have none. */
    async register(to: Destination, password: string | undefined, language: Language) {
      await attempt(async () => {
        challengeId = await client.register({
          ...to,
          ...(password === undefined ? {} : { password }),
          language,
        });
        return { status: 'ready', sent: { to, again: after(secondsBetweenCodes) } };
      });
    },
    /** The language is that of the message, which is the page's as for the first one. */
    async requestNewCode(language: Language) {
      if (state.status !== 'ready' || !state.sent) return;
      await attempt(
        async (sent) => {
          const { to } = sent!;
          await client.requestVerificationCode(kindOf(to), challengeId, language);
          return { status: 'ready', sent: { to, again: after(secondsBetweenCodes) } };
        },
        signUpError,
        true,
      );
    },
    async submitCode(code: string) {
      if (state.status !== 'ready' || !state.sent) return;
      await attempt(async (sent) => {
        const body = { challenge_id: challengeId, code };
        const result = await client.verifyRegistration(kindOf(sent!.to), body);
        // With the code still there, so that its screen stays while the browser leaves the page.
        return result.status === 'pending' ? result : { status: 'signed_in', sent: sent! };
      }, refusedAs('wrong_code'));
    },
    /** The link of a message, which only an email holds. Its challenge is one of its own. */
    async verifyLink({ challengeId, code }: SignInLink) {
      await attempt(async () => {
        const body = { challenge_id: challengeId, code };
        const result = await client.verifyRegistration('email', body);
        return result.status === 'pending' ? result : { status: 'signed_in' };
      }, refusedAs('broken_link'));
    },
    /** For leaving a screen: its code and its error are of no use on the next one. */
    reset() {
      if (state.status !== 'ready') return;
      challengeId = '';
      become({ status: 'ready' });
    },
  };
}

export type SignUpFlow = ReturnType<typeof createSignUpFlow>;
