import 'server-only';
import { AuthEngineError, type SessionDetails } from '@katipwork/auth-engine-core';
import { cookies } from 'next/headers.js';
import { checkOptions, connectionOf, type AuthEngineOptions, type Pages } from './config.js';
import { internals, type Internals } from './internals.js';
import { createHandlers } from './route.js';
import { isToken, serverClient, sessionCookie } from './upstream.js';

export { AuthEngineError };
export type { AuthEngineOptions, Pages };
export type { RouteHandler } from './route.js';
/** Who is signed in, as auth-engine tells it. */
export type Session = SessionDetails;

export interface AuthEngine {
  /** For the route `app/auth-engine/[...path]/route.ts`. */
  handlers: ReturnType<typeof createHandlers>;
  /**
   * Who is signed in, for a server component or a route handler. `null` when nobody is. Throws
   * `AuthEngineError` when auth-engine cannot say.
   */
  getSession(): Promise<Session | null>;
  /**
   * Ends the Session and removes its cookie, from a Server Action or a route handler. Throws
   * `AuthEngineError`, and keeps the cookie, when the Session could not be ended.
   */
  signOut(): Promise<void>;
  [internals]: Internals;
}

const ended = (error: unknown) =>
  error instanceof AuthEngineError && error.code === 'invalid_session';

export function createAuthEngine(options: AuthEngineOptions): AuthEngine {
  checkOptions(options);
  const client = () => serverClient(connectionOf(options));
  const token = async () => {
    const store = await cookies();
    const value = store.get(sessionCookie)?.value;
    return { store, value: isToken(value) ? value : undefined };
  };

  return {
    handlers: createHandlers(options),
    async getSession() {
      const { value } = await token();
      if (!value) return null;
      try {
        return await client().getSession(value);
      } catch (error) {
        if (ended(error)) return null;
        throw error;
      }
    },
    async signOut() {
      const { store, value } = await token();
      if (!value) return;
      try {
        await client().signOut(value);
      } catch (error) {
        if (!ended(error)) throw error;
      }
      // A browser takes a __Host- cookie, also to remove it, only with Secure and Path=/.
      store.set(sessionCookie, '', {
        maxAge: 0,
        path: '/',
        secure: true,
        httpOnly: true,
        sameSite: 'lax',
      });
    },
    [internals]: { options, client },
  };
}
