import type { Client } from './client.js';
import { signInError, type SignInError, type SignInState } from './flow.js';
import type { Language } from './messages.js';
import type { SignInLink } from './sign-in-link.js';

/** Where a code goes. A number is `+` and digits, as `toPhoneNumber` makes it. */
export type Destination = { email: string } | { phone: string };

/** A code that was asked for. Whether one was sent, auth-engine does not say. */
export interface SentCode {
  to: Destination;
  /** When another may be asked for, in milliseconds since the epoch. */
  again: number;
}

/** What can go wrong with a code or a link, beside what can go wrong with a password. */
export type CodeError =
  | { kind: 'wrong_code' }
  | { kind: 'broken_link' }
  | { kind: 'invalid_phone' }
  | { kind: 'phone_not_allowed' }
  /** Without `seconds`, auth-engine gave no time to try again at. */
  | { kind: 'sms_limit'; seconds?: number };

/** A request that comes sooner is accepted and does nothing. */
export const secondsBetweenCodes = 60;

export function codeSteps(
  client: Client,
  now: () => number,
  getState: () => SignInState,
  become: (next: SignInState) => void,
) {
  /** The first step of a sign-in, by a code or a link. A refusal leaves the screen as it was. */
  const signIn = async (
    body: Parameters<Client['signIn']>[0],
    refused: CodeError,
    sent?: SentCode,
  ) => {
    const kept = sent ? { sent } : {};
    become({ status: 'submitting', ...kept });
    try {
      const result = await client.signIn(body);
      // With the code still there, so that its screen stays while the browser leaves the page.
      become(result.status === 'pending' ? result : { status: 'signed_in', ...kept });
    } catch (cause) {
      const error: SignInError = signInError(cause);
      become({
        status: 'ready',
        error: error.kind === 'wrong_credentials' ? refused : error,
        ...kept,
      });
    }
  };

  return {
    /** Asks for a code, the first or another. The language is that of the message. */
    async requestCode(to: Destination, language: Language) {
      const state = getState();
      if (state.status !== 'ready') return;
      const before = state.sent;
      become({ status: 'submitting', ...(before ? { sent: before } : {}) });
      try {
        await client.requestSignInCode({ ...to, language });
        become({ status: 'ready', sent: { to, again: now() + secondsBetweenCodes * 1000 } });
      } catch (cause) {
        const error = signInError(cause);
        const sent =
          before && error.kind === 'wait' ? { to, again: now() + error.seconds * 1000 } : before;
        become({ status: 'ready', error, ...(sent ? { sent } : {}) });
      }
    },
    async submitCode(code: string) {
      const state = getState();
      if (state.status !== 'ready' || !state.sent) return;
      await signIn({ ...state.sent.to, code }, { kind: 'wrong_code' }, state.sent);
    },
    async submitLink({ challengeId, code }: SignInLink) {
      if (getState().status !== 'ready') return;
      await signIn({ challenge_id: challengeId, code }, { kind: 'broken_link' });
    },
    /** For leaving a screen: its code and its error are of no use on the next one. */
    reset() {
      if (getState().status === 'ready') become({ status: 'ready' });
    },
  };
}
