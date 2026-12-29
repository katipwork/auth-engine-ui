import 'server-only';
import {
  AuthEngineError,
  beginPasswordResetUrl,
  beginSettingsUrl,
  beginSignInUrl,
  beginSignUpUrl,
  type Language,
  type SessionDetails,
} from '@katipwork/auth-engine-core';
import { cookies } from 'next/headers.js';
import { checkOptions, connectionOf, tenantIdOf, type AuthEngineOptions } from './config.js';
import { internals, type Internals } from './internals.js';
import { isToken, serverClient, sessionCookie } from './upstream.js';

export { AuthEngineError };
export type { AuthEngineOptions };
export type {
  SignOutMode,
  SignOutSetting,
  TraitText,
  TraitWords,
} from '@katipwork/auth-engine-core';
/** Who is signed in, as auth-engine tells it. */
export type Session = SessionDetails;

export interface AuthEngine {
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
  /**
   * The address that begins a sign-in through a Browser Flow, for a "Sign in" link of the
   * application. Use a plain `<a>`: a link that is fetched ahead would begin flows. `returnTo` is
   * one of the Tenant's `allowed_urls`, in full; without it, the Tenant's
   * `browser_default_return_url`. `language` is that of the options unless given here.
   */
  signInUrl(options?: { returnTo?: string | undefined; language?: Language | undefined }): string;
  /**
   * The address that begins a sign-up through a Browser Flow, with the options of `signInUrl`,
   * for a "Sign up" link of the application.
   */
  signUpUrl(options?: { returnTo?: string | undefined; language?: Language | undefined }): string;
  /**
   * The address that begins the replacing of a forgotten password, with the options of
   * `signInUrl`. `returnTo` is where the person goes once they have signed in with the new one.
   */
  passwordResetUrl(options?: {
    returnTo?: string | undefined;
    language?: Language | undefined;
  }): string;
  /**
   * The address that begins the changing of one's own Traits, for a link of the application. It
   * takes no `returnTo`: the person stays on the page. It needs auth-engine 0.7.0 or newer and the
   * Tenant's `browser_settings_url`, without which auth-engine answers `not_found`.
   */
  settingsUrl(options?: { language?: Language | undefined }): string;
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
    signInUrl({ returnTo, language = options.language } = {}) {
      const { browserUrl } = options;
      return beginSignInUrl({ browserUrl, tenantId: tenantIdOf(options), returnTo, language });
    },
    signUpUrl({ returnTo, language = options.language } = {}) {
      const { browserUrl } = options;
      return beginSignUpUrl({ browserUrl, tenantId: tenantIdOf(options), returnTo, language });
    },
    passwordResetUrl({ returnTo, language = options.language } = {}) {
      const { browserUrl } = options;
      const tenantId = tenantIdOf(options);
      return beginPasswordResetUrl({ browserUrl, tenantId, returnTo, language });
    },
    settingsUrl({ language = options.language } = {}) {
      const { browserUrl } = options;
      return beginSettingsUrl({ browserUrl, tenantId: tenantIdOf(options), language });
    },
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
