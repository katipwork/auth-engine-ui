import { AuthEngineError, type Client } from './client.js';
import type { Language } from './messages.js';
import { isPasswordRefusal, type PasswordRefusal } from './new-password.js';

/** A link is sent for an address at most this often. A request that comes sooner does nothing. */
export const secondsBetweenResetLinks = 5 * 60;

/** Why a request of these pages did not succeed. */
export type ResetError =
  { kind: 'wait'; seconds: number } | { kind: 'unreachable' } | { kind: 'not_available' };

export type ResetRequestError =
  | ResetError
  /** Told only by a Tenant that turned the protection against enumeration off. */
  | { kind: 'unknown_address' };

export type NewPasswordError =
  | ResetError
  /** A refusal of the password alone. The token still works. */
  | { kind: 'password'; code: PasswordRefusal };

/** A link that was asked for. Whether one was sent, auth-engine does not say. */
export interface AskedLink {
  email: string;
  /** When another may be asked for, in milliseconds since the epoch. */
  again: number;
}

export type ResetRequestState =
  | { status: 'ready'; error?: ResetRequestError; sent?: AskedLink }
  | { status: 'submitting'; sent?: AskedLink };

export type NewPasswordState =
  | { status: 'ready'; error?: NewPasswordError }
  | { status: 'submitting' }
  /** The password is set and every Session of the person has ended. */
  | { status: 'done' }
  /** The token is used, expired, replaced or unknown, which auth-engine does not tell apart. */
  | { status: 'expired' }
  /** The page was opened without a link that holds one token. */
  | { status: 'no_link' };

const errorOf = (error: unknown): ResetError => {
  if (!(error instanceof AuthEngineError)) return { kind: 'not_available' };
  switch (error.code) {
    case 'rate_limited':
      return { kind: 'wait', seconds: error.retryAfter ?? 30 };
    case 'unreachable':
    case 'unavailable':
      return { kind: 'unreachable' };
    default:
      return { kind: 'not_available' };
  }
};
const codeOf = (error: unknown) => (error instanceof AuthEngineError ? error.code : undefined);

const store = <State>(initial: State) => {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    become(next: State) {
      state = next;
      for (const listener of listeners) listener();
    },
  };
};

/** Asking for the link by which a forgotten password is replaced. */
export function createResetRequestFlow(client: Client, now: () => number = Date.now) {
  const { getState, subscribe, become } = store<ResetRequestState>({ status: 'ready' });
  // When each address may be asked for again. A request that comes sooner is accepted and sends
  // nothing, so a countdown that began anew for it would promise too much.
  const asked = new Map<string, number>();

  return {
    getState,
    subscribe,
    /** Asks for a link, the first or another. The language is that of the message. */
    async request(email: string, language: Language) {
      const state = getState();
      if (state.status !== 'ready') return;
      const before = state.sent;
      const waiting = asked.get(email);
      if (waiting !== undefined && now() < waiting) {
        return become({ status: 'ready', sent: { email, again: waiting } });
      }
      become({ status: 'submitting', ...(before ? { sent: before } : {}) });
      try {
        await client.requestPasswordReset({ email, language });
        const again = now() + secondsBetweenResetLinks * 1000;
        asked.set(email, again);
        become({ status: 'ready', sent: { email, again } });
      } catch (cause) {
        const error: ResetRequestError =
          codeOf(cause) === 'identifier_not_found' ? { kind: 'unknown_address' } : errorOf(cause);
        // An unknown address is said under its field, so there is no screen of a sent link left.
        const sent =
          error.kind === 'unknown_address'
            ? undefined
            : before && error.kind === 'wait'
              ? { ...before, again: now() + error.seconds * 1000 }
              : before;
        become({ status: 'ready', error, ...(sent ? { sent } : {}) });
      }
    },
    /** For leaving the screen of a sent link, and what was said of the address. */
    reset() {
      if (getState().status === 'ready') become({ status: 'ready' });
    },
  };
}

/** Choosing a new password with the token of a link. The token is held here and nowhere else. */
export function createNewPasswordFlow(client: Client, token: string | undefined) {
  const { getState, subscribe, become } = store<NewPasswordState>(
    token ? { status: 'ready' } : { status: 'no_link' },
  );

  return {
    getState,
    subscribe,
    async submit(password: string) {
      if (getState().status !== 'ready' || !token) return;
      become({ status: 'submitting' });
      try {
        await client.resetPassword({ token, password });
        become({ status: 'done' });
      } catch (cause) {
        const code = codeOf(cause);
        if (code === 'invalid_reset_token') return become({ status: 'expired' });
        const error: NewPasswordError =
          code && isPasswordRefusal(code) ? { kind: 'password', code } : errorOf(cause);
        become({ status: 'ready', error });
      }
    },
  };
}
