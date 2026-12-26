import type { components } from './api.js';
import type { BrowserFlow } from './browser-flow.js';
import type { ConsentRequest, OwnUser } from './consent.js';
import type { Language } from './messages.js';
import type { LogoutRequest } from './sign-out.js';

export type SignInRequest = components['schemas']['SignInRequest'];
export type PendingSignIn = components['schemas']['PendingSignIn'];
export type SessionDetails = components['schemas']['SessionDetails'];
export type SignInOptions = components['schemas']['SignInOptions'];
export type SignInCodeRequest = components['schemas']['SignInCodeRequest'];
export type RegisterRequest = components['schemas']['RegisterRequest'];
export type VerificationRequest = components['schemas']['VerifyEmailRequest'];

type IdentifierKind = components['schemas']['IdentifierKind'];
export type PasswordResetRequest = components['schemas']['PasswordResetRequest'];
export type ResetPasswordRequest = components['schemas']['ResetPasswordRequest'];

/** What a sign-in ends in. The Session itself is in a cookie, which the client never reads. */
export type SignInResult = { status: 'signed_in' } | { status: 'pending'; pending: PendingSignIn };

/** What an authenticator app is set up with. */
export interface Enrolment {
  secret: string;
  otpauthUrl: string;
}

/** The first code of an Enrolment was right. The Recovery Codes are given here and never again. */
export interface Enrolled {
  recoveryCodes: string[];
  next: SignInResult;
}

/** An address or a number to add, with the token of the Pending Sign-in that asks for one. */
export type IdentifierToAdd = { pending_sign_in_token: string; language?: Language } & (
  { email: string } | { phone: string }
);

/** As much of `fetch` as the client uses. The caller adds what its own platform needs. */
export type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

/**
 * A request that did not succeed. `code` is the one of auth-engine's error envelope, or
 * `unreachable` when nothing answered for it, or `unexpected_response`.
 */
export class AuthEngineError extends Error {
  override readonly name = 'AuthEngineError';
  readonly code: string;
  readonly status: number | undefined;
  /** Seconds to wait, from `Retry-After`. */
  readonly retryAfter: number | undefined;

  constructor(code: string, status?: number, retryAfter?: number, options?: { cause: unknown }) {
    super(`auth-engine: ${code}${status === undefined ? '' : ` (${status})`}`, options);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export interface ClientSettings {
  /** Where the User API is, the version included. */
  baseUrl: string;
  /** Sent with every request. */
  headers: Record<string, string>;
  fetch: Fetch;
}

const parse = (text: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
};

// Only a Pending Sign-in has `pending_sign_in_token`. A Session given as a cookie has no token in
// the body, so the absence of `session_token` tells nothing.
const resultOf = (answer: Record<string, unknown>): SignInResult => {
  if ('pending_sign_in_token' in answer) {
    return { status: 'pending', pending: answer as unknown as PendingSignIn };
  }
  if (typeof answer['user_id'] === 'string') return { status: 'signed_in' };
  throw new AuthEngineError('unexpected_response');
};

const logoutPath = (challenge: string) =>
  `/oauth2/logout-requests/${encodeURIComponent(challenge)}`;

const consentPath = (challenge: string) =>
  `/oauth2/consent-requests/${encodeURIComponent(challenge)}`;

const redirectOf = ({ redirect_to: to }: Record<string, unknown>) => {
  if (typeof to !== 'string' || !to) throw new AuthEngineError('unexpected_response');
  return to;
};

export function createClient({ baseUrl, headers, fetch }: ClientSettings) {
  const request = async (
    method: string,
    path: string,
    {
      token,
      cookie,
      body,
      empty,
    }: { token?: string; cookie?: string; body?: object; empty?: number } = {},
  ) => {
    let status: number;
    let retryAfter: string | null;
    let text: string;
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...headers,
          ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      status = response.status;
      retryAfter = response.headers.get('Retry-After');
      text = await response.text();
    } catch (cause) {
      throw new AuthEngineError('unreachable', undefined, undefined, { cause });
    }

    const json = parse(text);
    if (status >= 200 && status < 300) {
      // `empty` is the status that this call is answered with and nothing in the body.
      if (status === 204 || json || (status === empty && text === '')) return json ?? {};
      throw new AuthEngineError('unexpected_response', status);
    }
    const code = (json?.['error'] as { code?: unknown } | undefined)?.code;
    const seconds = Number(retryAfter);
    throw new AuthEngineError(
      typeof code === 'string' ? code : status >= 500 ? 'unreachable' : 'unexpected_response',
      status,
      Number.isInteger(seconds) && seconds > 0 ? seconds : undefined,
    );
  };

  return {
    async startEnrolment(token: string): Promise<Enrolment> {
      const answer = await request('POST', '/user/second-factor', {
        body: { pending_sign_in_token: token },
      });
      const { secret, otpauth_url: otpauthUrl } = answer;
      if (typeof secret !== 'string' || typeof otpauthUrl !== 'string') {
        throw new AuthEngineError('unexpected_response');
      }
      return { secret, otpauthUrl };
    },
    async confirmEnrolment(body: {
      pending_sign_in_token: string;
      totp_code: string;
      /** That of the messages that auth-engine sends about it. */
      language?: Language;
    }): Promise<Enrolled> {
      const answer = await request('POST', '/user/second-factor/confirmation', { body });
      const { recovery_codes: codes, ...rest } = answer;
      if (!Array.isArray(codes) || !codes.every((code) => typeof code === 'string')) {
        throw new AuthEngineError('unexpected_response');
      }
      return { recoveryCodes: codes, next: resultOf(rest) };
    },
    /**
     * Has a code sent to an address or a number, and gives the id that the code is returned
     * with. auth-engine answers the same where somebody else holds it and nothing was sent.
     */
    async addIdentifier(body: IdentifierToAdd): Promise<string> {
      const { identifier_id: id } = await request('POST', '/user/identifiers', { body });
      if (typeof id !== 'string') throw new AuthEngineError('unexpected_response');
      return id;
    },
    /** A Pending Sign-in again where another is still missing. */
    async verifyIdentifier(
      id: string,
      body: { pending_sign_in_token: string; code: string; language?: Language },
    ): Promise<SignInResult> {
      const path = `/user/identifiers/${encodeURIComponent(id)}/verification`;
      return resultOf(await request('POST', path, { body }));
    },
    async signIn(body: SignInRequest): Promise<SignInResult> {
      return resultOf(await request('POST', '/sessions', { body }));
    },
    /** Accepted whether or not an account exists, and whether or not anything was sent. */
    async requestSignInCode(body: SignInCodeRequest): Promise<void> {
      await request('POST', '/sign-in-codes', { body, empty: 202 });
    },
    /**
     * Gives the id that the code is returned with. auth-engine answers the same where the address
     * or number has an account and nothing was sent.
     */
    async register(body: RegisterRequest): Promise<string> {
      const { challenge_id: id } = await request('POST', '/users', { body });
      if (typeof id !== 'string') throw new AuthEngineError('unexpected_response');
      return id;
    },
    /** Signs the person in, or leaves them with a Pending Sign-in. */
    async verifyRegistration(
      kind: IdentifierKind,
      body: VerificationRequest,
    ): Promise<SignInResult> {
      return resultOf(await request('POST', `/${kind}-verifications`, { body }));
    },
    /** Accepted whether or not anything was sent. */
    async requestVerificationCode(
      kind: IdentifierKind,
      challengeId: string,
      language: Language,
    ): Promise<void> {
      const body = { challenge_id: challengeId, language };
      await request('POST', `/${kind}-verification-codes`, { body, empty: 202 });
    },
    /** Accepted whether or not an account exists, unless the Tenant turned that protection off. */
    async requestPasswordReset(body: PasswordResetRequest): Promise<void> {
      await request('POST', '/password-reset-requests', { body, empty: 202 });
    },
    /** Sets the password and ends every Session of the person. Nobody is signed in by it. */
    async resetPassword(body: ResetPasswordRequest): Promise<void> {
      await request('POST', '/password-resets', { body });
    },
    /**
     * Reads a Browser Flow, from a server only: a page cannot set `Cookie`. `cookie` holds the
     * browser's cookies of the flow, which `browserFlowCookies` picks out.
     */
    async getBrowserFlow(tenantId: string, flowId: string, cookie: string): Promise<BrowserFlow> {
      const path = `/tenants/${encodeURIComponent(tenantId)}/browser/flows/${encodeURIComponent(flowId)}`;
      const answer = await request('GET', path, { cookie });
      const { kind, step, methods, action, csrf_token: csrf, values } = answer;
      if (
        ![kind, step, action, csrf].every((value) => typeof value === 'string') ||
        !Array.isArray(methods) ||
        typeof values !== 'object' ||
        values === null
      ) {
        throw new AuthEngineError('unexpected_response');
      }
      return answer as unknown as BrowserFlow;
    },
    async getLogoutRequest(challenge: string): Promise<LogoutRequest> {
      const answer = await request('GET', logoutPath(challenge));
      const { client } = answer;
      if (client !== null && typeof (client as { client_id?: unknown })?.client_id !== 'string') {
        throw new AuthEngineError('unexpected_response');
      }
      return answer as unknown as LogoutRequest;
    },
    /** Signs the person out of the browser. The address is where the browser is to be sent. */
    async acceptLogoutRequest(challenge: string): Promise<string> {
      return redirectOf(await request('POST', `${logoutPath(challenge)}/accept`));
    },
    /** Ends nothing. The address is where the browser is to be sent. */
    async rejectLogoutRequest(challenge: string): Promise<string> {
      return redirectOf(await request('POST', `${logoutPath(challenge)}/reject`));
    },
    async getConsentRequest(challenge: string): Promise<ConsentRequest> {
      const answer = await request('GET', consentPath(challenge));
      const { client, requested_scope: scopes, subject, skip } = answer;
      if (
        typeof (client as { client_name?: unknown } | null)?.client_name !== 'string' ||
        !Array.isArray(scopes) ||
        !scopes.every((scope) => typeof scope === 'string') ||
        typeof subject !== 'string' ||
        typeof skip !== 'boolean'
      ) {
        throw new AuthEngineError('unexpected_response');
      }
      return answer as unknown as ConsentRequest;
    },
    /**
     * Grants the scopes to the Client, for the person whose Session `token` is. The address is
     * where the browser is to be sent.
     */
    async acceptConsentRequest(
      challenge: string,
      token: string,
      body: { grant_scope: string[]; remember: boolean },
    ): Promise<string> {
      return redirectOf(
        await request('POST', `${consentPath(challenge)}/accept`, { token, body }),
      );
    },
    /** The Client is told `access_denied`. The address is where the browser is to be sent. */
    async rejectConsentRequest(challenge: string): Promise<string> {
      return redirectOf(await request('POST', `${consentPath(challenge)}/reject`));
    },
    async getOwnUser(token: string): Promise<OwnUser> {
      const answer = await request('GET', '/user', { token });
      const { id, identifiers } = answer;
      if (typeof id !== 'string' || !Array.isArray(identifiers)) {
        throw new AuthEngineError('unexpected_response');
      }
      return answer as unknown as OwnUser;
    },
    async getSession(token: string) {
      return (await request('GET', '/session', { token })) as unknown as SessionDetails;
    },
    async signOut(token: string): Promise<void> {
      await request('DELETE', '/session', { token });
    },
    async getSignInOptions(): Promise<SignInOptions> {
      return (await request('GET', '/sign-in-options')) as unknown as SignInOptions;
    },
  };
}

export type Client = ReturnType<typeof createClient>;
