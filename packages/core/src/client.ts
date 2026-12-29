import type { components } from './api.js';
import type { BrowserFlow } from './browser-flow.js';
import type { ConsentRequest, OwnUser } from './consent.js';
import type { LogoutRequest } from './sign-out.js';

export type SessionDetails = components['schemas']['SessionDetails'];
type Options = components['schemas']['SignInOptions'];
/** An auth-engine older than 0.7.0 says nothing of `browser_settings`. */
export type SignInOptions = Omit<Options, 'browser_settings'> &
  Partial<Pick<Options, 'browser_settings'>>;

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
    { token, cookie, body }: { token?: string; cookie?: string; body?: object } = {},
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
      if (status === 204 || json) return json ?? {};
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
    /**
     * Whether auth-engine has Browser Flows, which it has from 0.5.0 on, asked without beginning
     * one: there is no flow of this id, and an auth-engine without them has no such path.
     */
    async hasBrowserFlows(tenantId: string): Promise<boolean> {
      const none = 'flw_00000000000000000000000000';
      try {
        await request('GET', `/tenants/${encodeURIComponent(tenantId)}/browser/flows/${none}`);
      } catch (error) {
        if (error instanceof AuthEngineError && error.code === 'not_found') return false;
        if (error instanceof AuthEngineError && error.code === 'flow_not_found') return true;
        throw error;
      }
      return true;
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
      return redirectOf(await request('POST', `${consentPath(challenge)}/accept`, { token, body }));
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
