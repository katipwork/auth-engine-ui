import type { components } from './api.js';

export type SignInRequest = components['schemas']['SignInRequest'];
export type PendingSignIn = components['schemas']['PendingSignIn'];
export type SessionDetails = components['schemas']['SessionDetails'];
export type SignInOptions = components['schemas']['SignInOptions'];
export type SignInCodeRequest = components['schemas']['SignInCodeRequest'];

/** What a sign-in ends in. The Session itself is in a cookie, which the client never reads. */
export type SignInResult = { status: 'signed_in' } | { status: 'pending'; pending: PendingSignIn };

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

export function createClient({ baseUrl, headers, fetch }: ClientSettings) {
  const request = async (
    method: string,
    path: string,
    { token, body, empty }: { token?: string; body?: object; empty?: number } = {},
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
    async signIn(body: SignInRequest): Promise<SignInResult> {
      const answer = await request('POST', '/sessions', { body });
      // Only a Pending Sign-in has this. A Session given as a cookie has no token in the body,
      // so the absence of `session_token` tells nothing.
      if ('pending_sign_in_token' in answer) {
        return { status: 'pending', pending: answer as unknown as PendingSignIn };
      }
      if (typeof answer['user_id'] === 'string') return { status: 'signed_in' };
      throw new AuthEngineError('unexpected_response');
    },
    /** Accepted whether or not an account exists, and whether or not anything was sent. */
    async requestSignInCode(body: SignInCodeRequest): Promise<void> {
      await request('POST', '/sign-in-codes', { body, empty: 202 });
    },
    async getSession(token: string) {
      return (await request('GET', '/session', { token })) as unknown as SessionDetails;
    },
    async signOut(token: string): Promise<void> {
      await request('DELETE', '/session', { token });
    },
    async getSignInOptions() {
      return (await request('GET', '/sign-in-options')) as unknown as SignInOptions;
    },
  };
}

export type Client = ReturnType<typeof createClient>;
