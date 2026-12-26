import { AuthEngineError } from '@katipwork/auth-engine-core';
import { connectionOf, type AuthEngineOptions, type Connection } from './config.js';
import { isToken, report, serverClient, sessionCookie, upstreamFetch } from './upstream.js';

export type RouteHandler = (
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) => Promise<Response>;

interface Operation {
  method: string;
  /**
   * Matched one by one with the decoded segments of the request, which are sent upstream only
   * when every one of them matches. A pattern stands for an id and matches nothing else.
   */
  path: readonly (string | RegExp)[];
  /** The fields of a success that the page is given, by status. */
  success: Readonly<Record<number, readonly string[]>>;
  /**
   * The status at which a Session has started, unless the answer is a Pending Sign-in that goes on.
   */
  session?: number;
  /** The status that auth-engine answers with no body. */
  empty?: number;
  /**
   * `false` for a request made with the token of a Pending Sign-in in its body. auth-engine
   * refuses that together with a Session, and a browser may hold the cookie of an earlier one.
   */
  cookie?: false;
  /** For a success that ends every Session of a person, who may be the one of this browser. */
  endsSessions?: true;
}

/** An id of an Identifier: its prefix and 26 characters of Crockford's base32 in lower case. */
const identifierId = /^idn_[0-9a-hjkmnp-tv-z]{26}$/;

/** A verification answers with a Session or a Pending Sign-in, under one status. */
const verified = [
  'user_id',
  'pending_sign_in_token',
  'expires_at',
  'requires',
  'missing_identifier_kinds',
];

/**
 * The whole of what the route forwards: what the pages of this library call from a browser.
 * The Admin API and the Management API are never among them.
 */
const operations: readonly Operation[] = [
  {
    method: 'POST',
    path: ['v1', 'sessions'],
    success: {
      201: ['user_id'],
      200: ['pending_sign_in_token', 'expires_at', 'requires', 'missing_identifier_kinds'],
    },
    session: 201,
  },
  { method: 'POST', path: ['v1', 'sign-in-codes'], success: { 202: [] }, empty: 202 },
  // Registering and verifying. No Session goes with them, and the last two can start one.
  {
    method: 'POST',
    path: ['v1', 'users'],
    success: { 202: ['challenge_id', 'expires_at'] },
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'email-verification-codes'],
    success: { 202: [] },
    empty: 202,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'phone-verification-codes'],
    success: { 202: [] },
    empty: 202,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'email-verifications'],
    success: { 200: verified },
    session: 200,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'phone-verifications'],
    success: { 200: verified },
    session: 200,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'user', 'second-factor'],
    success: { 201: ['secret', 'otpauth_url', 'expires_at'] },
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'user', 'second-factor', 'confirmation'],
    success: {
      201: [
        'user_id',
        'recovery_codes',
        'pending_sign_in_token',
        'expires_at',
        'requires',
        'missing_identifier_kinds',
      ],
    },
    session: 201,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'user', 'identifiers'],
    success: { 202: ['identifier_id'] },
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'user', 'identifiers', identifierId, 'verification'],
    success: {
      200: ['pending_sign_in_token', 'expires_at', 'requires', 'missing_identifier_kinds'],
      201: ['user_id'],
    },
    session: 201,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'password-reset-requests'],
    success: { 202: [] },
    empty: 202,
    cookie: false,
  },
  {
    method: 'POST',
    path: ['v1', 'password-resets'],
    success: { 204: [] },
    empty: 204,
    cookie: false,
    endsSessions: true,
  },
];

const largestBody = 64 * 1024;

// On globalThis, so that it is once in a process however often this module is loaded.
const warned = Symbol.for('@katipwork/auth-engine-nextjs:warned');

/**
 * Says once that nobody decided about `trustForwardedFor`. In production only, and from a request:
 * `next build` runs as production too and has nothing to be warned of.
 */
export const warnUndecided = ({
  trustForwardedFor,
}: {
  trustForwardedFor?: boolean | undefined;
}) => {
  const loaded = globalThis as { [warned]?: true };
  if (trustForwardedFor !== undefined || process.env['NODE_ENV'] !== 'production') return;
  if (loaded[warned]) return;
  loaded[warned] = true;
  console.warn(
    '[auth-engine] `trustForwardedFor` is not set, so no visitor’s address is passed to ' +
      'auth-engine: all visitors are counted as one address, and the wrong passwords of one make ' +
      'everybody wait. Behind a proxy that writes X-Forwarded-For itself, set ' +
      '`trustForwardedFor: true`. Otherwise set `trustForwardedFor: false` to keep it so and ' +
      'silence this warning. See "Put a proxy in front of your application" in the README of ' +
      '@katipwork/auth-engine-nextjs.',
  );
};

const answer = (status: number, body: object, headers = new Headers()) => {
  headers.set('Cache-Control', 'no-store');
  return Response.json(body, { status, headers });
};
const refusal = (status: number, code: string, headers?: Headers) =>
  answer(status, { error: { code } }, headers);
// What a visitor is told of anything that is the developer's to mend.
const unavailable = () => refusal(502, 'sign_in_unavailable');

const decode = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
};

/** The operation asked for, and the path to ask auth-engine at. */
const find = (method: string, segments: string[]) => {
  const decoded = segments.map(decode);
  for (const operation of operations) {
    const matches =
      operation.method === method &&
      operation.path.length === decoded.length &&
      operation.path.every((expected, at) => {
        const segment = decoded[at];
        if (typeof expected === 'string') return segment === expected;
        return segment !== undefined && expected.test(segment);
      });
    if (matches) return { operation, path: decoded.join('/') };
  }
  return undefined;
};

const hostname = (url: string) => (URL.canParse(url) ? new URL(url).hostname : undefined);

const cookieOf = (request: Request) => {
  for (const pair of request.headers.get('cookie')?.split(';') ?? []) {
    const [name, ...value] = pair.split('=');
    const token = value.join('=').trim();
    if (name?.trim() === sessionCookie && isToken(token)) return token;
  }
  return undefined;
};

/** A sign-up page collects no Traits, so a Tenant must ask for none. */
const noTraits =
  'This library collects no Traits at registration. The Traits Schema of the Tenant must not ' +
  'require one.';

/** Settings of auth-engine or of this application, told on the server. */
const hints: Record<string, string> = {
  origin_not_allowed:
    'List the origin of the pages in the Allowed URLs (`allowed_urls`) of the Tenant. For a ' +
    'browser that already holds a Session cookie, also check that AUTH_ENGINE_TRUSTED_PROXIES ' +
    'of auth-engine names the address of this server.',
  unauthenticated: 'auth-engine does not know the Publishable Key.',
  wrong_key_kind: 'auth-engine refuses this kind of key here.',
  tenant_disabled: 'The Tenant is disabled.',
  not_found: 'Is `url` the address of auth-engine, without /v1?',
  smtp_sender_not_configured: 'Email goes through SMTP, and the Tenant has no SMTP Sender.',
  http_sender_not_configured:
    'The Tenant has no HTTP Sender, which sends SMS, and email where `email_sender` is "http".',
  password_reset_link_not_configured:
    'The Tenant has no `password_reset_link_url`, the page that the link of a reset opens.',
  captcha_required: 'The Tenant asks for Turnstile here, which this library does not show yet.',
  verification_link_not_configured:
    'Set `verification_link_url` of the Tenant to the address of the page that `<SignUp />` is on.',
  invalid_traits: noTraits,
  trait_not_user_managed: noTraits,
  traits_schema_not_set: noTraits,
  traits_too_large: noTraits,
};

const revoke = async (connection: Connection, token: string) => {
  try {
    await serverClient(connection).signOut(token);
    return 'The Session was ended.';
  } catch {
    return 'The Session could not be ended and stays until it expires.';
  }
};

// A browser takes a __Host- cookie, also to remove it, only with Secure and Path=/.
const removedCookie = `${sessionCookie}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** Whether auth-engine says that the Session is over. Where it cannot say, it is not. */
const isOver = async (connection: Connection, token: string) => {
  try {
    await serverClient(connection).getSession(token);
    return false;
  } catch (error) {
    return error instanceof AuthEngineError && error.code === 'invalid_session';
  }
};

export function createHandlers(options: AuthEngineOptions) {
  const forward = async (request: Request, operation: Operation, path: string) => {
    const connection = connectionOf(options);
    const origin = request.headers.get('origin');
    // The host that the person's browser asked for: what a proxy in front named last, or the
    // Host, which Next.js writes into the same header when nothing is in front.
    const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host'))
      ?.split(',')
      .at(-1)
      ?.trim();
    // A browser sends Origin with every request that changes something. Cookie mode needs it to
    // be of the host addressed, and it is what keeps another site from using this route.
    if (!origin || !host || hostname(origin) !== hostname(`http://${host}`)) {
      report(
        'Refused a request whose Origin is not of the host it addressed. A proxy in front has ' +
          'to keep Host or set X-Forwarded-Host.',
      );
      return refusal(403, 'origin_not_allowed');
    }

    if (Number(request.headers.get('content-length')) > largestBody) {
      return refusal(413, 'request_too_large');
    }
    const body = await request.text();
    if (body.length > largestBody) return refusal(413, 'request_too_large');

    const headers: Record<string, string> = {
      'X-Auth-Engine-Key': connection.publishableKey,
      'Content-Type': 'application/json',
      Origin: origin,
      'X-Forwarded-Host': host,
    };
    const userAgent = request.headers.get('user-agent');
    if (userAgent) headers['User-Agent'] = userAgent;
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (options.trustForwardedFor && forwardedFor) headers['X-Forwarded-For'] = forwardedFor;
    const token = operation.cookie === false ? undefined : cookieOf(request);
    if (token) headers['Cookie'] = `${sessionCookie}=${token}`;

    // auth-engine counts sign-ins, codes asked for and codes refused by the person's address.
    warnUndecided(options);

    let response: Response;
    let text: string;
    try {
      response = await upstreamFetch(`${connection.url}/${path}`, {
        method: operation.method,
        headers,
        body,
      });
      text = await response.text();
    } catch (error) {
      report(`auth-engine could not be reached: ${String(error)}`);
      return refusal(503, 'unreachable');
    }

    const passed = new Headers();
    for (const cookie of response.headers.getSetCookie()) {
      if (cookie.startsWith(`${sessionCookie}=`)) passed.append('Set-Cookie', cookie);
    }
    if (text === '' && response.status === operation.empty) {
      passed.set('Cache-Control', 'no-store');
      // The cookie is removed only when its Session is over: the password that was set may be
      // that of somebody else than the person signed in here.
      const held = operation.endsSessions ? cookieOf(request) : undefined;
      if (held && (await isOver(connection, held))) passed.append('Set-Cookie', removedCookie);
      return new Response(null, { status: response.status, headers: passed });
    }

    let json: Record<string, unknown>;
    try {
      json = Object(JSON.parse(text)) as Record<string, unknown>;
    } catch {
      report(`auth-engine answered ${response.status} without JSON. Is \`url\` its address?`);
      // As for a page that reads the sign-in options: what fails there is between the two.
      return response.status >= 500 ? refusal(503, 'unreachable') : unavailable();
    }

    if (!response.ok) {
      const code = (json['error'] as { code?: unknown } | undefined)?.code;
      if (typeof code !== 'string') return unavailable();
      if (hints[code]) report(`auth-engine refused with ${code}. ${hints[code]}`);
      const retryAfter = response.headers.get('Retry-After');
      if (retryAfter) passed.set('Retry-After', retryAfter);
      return refusal(response.status, code, passed);
    }

    // Fail closed: a token in a body would be in the hands of every script on the page.
    if ('session_token' in json) {
      const leaked = json['session_token'];
      const ended = typeof leaked === 'string' ? await revoke(connection, leaked) : '';
      report(
        'auth-engine answered with the Session token in the body instead of a cookie, so ' +
          'nobody was signed in. Check that `session_cookie` is "enabled" for the Tenant, that ' +
          'AUTH_ENGINE_TRUSTED_PROXIES of auth-engine names the address of this server, and ' +
          `that the host of the pages reaches it in X-Forwarded-Host. ${ended}`,
      );
      return unavailable();
    }

    const fields = operation.success[response.status];
    if (!fields) return unavailable();
    const started = response.status === operation.session && !('pending_sign_in_token' in json);
    if (started && !passed.has('Set-Cookie')) {
      report('auth-engine started a Session and gave no cookie.');
      return unavailable();
    }
    const known = Object.fromEntries(
      fields.filter((field) => field in json).map((field) => [field, json[field]]),
    );
    return answer(response.status, known, passed);
  };

  const handle: RouteHandler = async (request, { params }) => {
    const found = find(request.method, (await params).path ?? []);
    return found ? forward(request, found.operation, found.path) : refusal(404, 'not_found');
  };

  return { GET: handle, POST: handle, PATCH: handle, DELETE: handle };
}
