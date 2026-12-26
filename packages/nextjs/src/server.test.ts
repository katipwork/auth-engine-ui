import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createAuthEngine, type AuthEngineOptions } from './server.js';

const jar = vi.hoisted(() => ({ value: undefined as string | undefined, set: vi.fn() }));
vi.mock('next/headers.js', () => ({
  cookies: async () => ({
    get: () => (jar.value === undefined ? undefined : { value: jar.value }),
    set: jar.set,
  }),
}));

const cookie = '__Host-auth_engine_session';
const options: AuthEngineOptions = {
  url: 'http://auth.internal:8080',
  publishableKey: 'pk_test',
  tenantId: 'tnt_abc',
  afterSignIn: '/account',
};

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}
let calls: Call[];
let answers: (() => Response)[];
const json = (status: number, body: unknown, headers: HeadersInit = {}) => {
  answers.push(() => Response.json(body, { status, headers }));
};
const empty = (status: number) => {
  answers.push(() => new Response(null, { status }));
};
const logged = () => vi.mocked(console.error).mock.calls.join('\n');

beforeEach(() => {
  calls = [];
  answers = [];
  jar.value = undefined;
  jar.set.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method!,
      headers: init.headers as Record<string, string>,
      body: init.body as string | undefined,
    });
    const answer = answers.shift();
    if (!answer) throw new TypeError('fetch failed');
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('configuration', () => {
  test('each page has to be a path of the application, and each may be left out', () => {
    expect(() => createAuthEngine({ ...options, pages: {} })).not.toThrow();
    const pages = { signIn: '/login', signUp: '/signup', forgotPassword: '/forgot-password' };
    expect(() => createAuthEngine({ ...options, pages })).not.toThrow();
    for (const name of Object.keys(pages)) {
      for (const path of ['https://elsewhere.test', '//elsewhere.test', '/\\host', 'login', '']) {
        expect(() => createAuthEngine({ ...options, pages: { [name]: path } })).toThrow(
          `pages.${name}`,
        );
      }
    }
  });

  test('a Secret Key is refused, and is not repeated', () => {
    const create = () => createAuthEngine({ ...options, publishableKey: 'sk_very_secret' });

    expect(create).toThrow(/Secret Key.*Publishable Key/);
    expect(create).not.toThrow(/very_secret/);
  });

  test.each([
    'sk_very_secret',
    // The secret keys that Cloudflare publishes for tests.
    '1x0000000000000000000000000000000AA',
    '2x0000000000000000000000000000000AA',
    '3x0000000000000000000000000000000AA',
  ])('a secret key is refused as the site key of Turnstile: %s', (turnstileSiteKey) => {
    const create = () => createAuthEngine({ ...options, turnstileSiteKey });

    expect(create).toThrow(/`turnstileSiteKey` holds a secret key/);
    expect(create).not.toThrow(new RegExp(turnstileSiteKey));
  });

  test.each([
    undefined,
    '',
    '1x00000000000000000000AA',
    '2x00000000000000000000AB',
    '1x00000000000000000000BB',
    '3x00000000000000000000FF',
  ])('a site key of Turnstile is taken: %s', (turnstileSiteKey) => {
    expect(() => createAuthEngine({ ...options, turnstileSiteKey })).not.toThrow();
  });

  test.each([
    'https://evil.test',
    '//evil.test',
    '//application.invalid/x',
    '/\\evil.test',
    '/\t/evil.test',
    'account',
    '',
  ])('afterSignIn %j is not a path of the application', (afterSignIn) => {
    expect(() => createAuthEngine({ ...options, afterSignIn })).toThrow(/afterSignIn/);
  });

  test.each(['TH', 'US', 'GB'])('defaultCountry %s is one', (defaultCountry) => {
    expect(() => createAuthEngine({ ...options, defaultCountry })).not.toThrow();
  });

  test.each(['th', 'THA', 'ZZ', '', ' TH'])('defaultCountry %j is refused', (defaultCountry) => {
    expect(() => createAuthEngine({ ...options, defaultCountry })).toThrow(/`defaultCountry`/);
  });

  test.each([
    'https://user:pass@cdn.test/logo.svg',
    'https://user@cdn.test/logo.svg',
    'http://:pass@cdn.test/logo.svg',
  ])('the logo %s, with a user or password, is refused', (logo) => {
    expect(() => createAuthEngine({ ...options, logo })).toThrow(/`logo`/);
  });

  test('missing values are not an error until they are needed, so that a build passes', async () => {
    const auth = createAuthEngine({ ...options, url: undefined, publishableKey: undefined });
    jar.value = 'st_1';

    await expect(auth.getSession()).rejects.toThrow(/`url`/);
  });

  test.each(['auth.internal', 'ftp://auth.internal', 'http://user:pass@auth.internal'])(
    'the url %s is refused',
    async (url) => {
      jar.value = 'st_1';
      await expect(createAuthEngine({ ...options, url }).getSession()).rejects.toThrow(/`url`/);
    },
  );
});

const post = (
  headers: Record<string, string> = {},
  body = '{"email":"ada@example.com","password":"p"}',
) =>
  new Request('http://app.test/auth-engine/v1/sessions', {
    method: 'POST',
    headers: {
      origin: 'http://app.test',
      host: 'app.test',
      'content-type': 'application/json',
      ...headers,
    },
    body,
  });

const send = (
  request: Request,
  path = ['v1', 'sessions'],
  extra: Partial<AuthEngineOptions> = {},
) => {
  const { handlers } = createAuthEngine({ ...options, ...extra });
  const handler = handlers[request.method as keyof typeof handlers];
  return handler(request, { params: Promise.resolve({ path }) });
};

const session = `${cookie}=st_new; Max-Age=60; Path=/; Secure; HttpOnly; SameSite=Lax`;

describe('the route', () => {
  test('forwards a sign-in with its own key, and the Session cookie comes back', async () => {
    json(201, { user_id: 'usr_1' }, [
      ['set-cookie', session],
      ['set-cookie', 'other=1'],
      ['access-control-allow-origin', 'http://app.test'],
      ['x-request-id', 'abc'],
    ]);

    const response = await send(
      post({
        cookie: `theirs=1; ${cookie}=st_old; another=2`,
        authorization: 'Bearer stolen',
        'x-auth-engine-key': 'sk_from_the_page',
        'user-agent': 'A browser',
      }),
    );

    expect(calls).toEqual([
      {
        url: 'http://auth.internal:8080/v1/sessions',
        method: 'POST',
        headers: {
          'X-Auth-Engine-Key': 'pk_test',
          'Content-Type': 'application/json',
          Origin: 'http://app.test',
          'X-Forwarded-Host': 'app.test',
          'User-Agent': 'A browser',
          Cookie: `${cookie}=st_old`,
        },
        body: '{"email":"ada@example.com","password":"p"}',
      },
    ]);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ user_id: 'usr_1' });
    expect(response.headers.getSetCookie()).toEqual([session]);
    expect([...response.headers.keys()].sort()).toEqual([
      'cache-control',
      'content-type',
      'set-cookie',
    ]);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  test('keeps the path of the url of auth-engine', async () => {
    json(401, { error: { code: 'invalid_credentials' } });

    await send(post(), undefined, { url: 'https://host.test/auth/' });

    expect(calls[0]!.url).toBe('https://host.test/auth/v1/sessions');
  });

  test('passes on a Pending Sign-in', async () => {
    const pending = {
      pending_sign_in_token: 'psi_1',
      expires_at: 'later',
      requires: 'second_factor',
    };
    json(200, pending);

    const response = await send(post());

    expect([response.status, await response.json()]).toEqual([200, pending]);
  });

  test('passes on a refusal with its code and Retry-After only', async () => {
    json(429, { error: { code: 'rate_limited', message: 'Wait.' } }, { 'retry-after': '30' });

    const response = await send(post());

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('30');
    expect(await response.json()).toEqual({ error: { code: 'rate_limited' } });
  });

  test.each([
    ['POST', ['v1', 'admin', 'users']],
    ['POST', ['v1', 'management', 'tenants']],
    ['GET', ['v1', 'users']],
    ['POST', ['v1', 'users', 'usr_1']],
    ['POST', ['v1', 'email-verification']],
    ['POST', ['v1', 'sessions', 'ses_1']],
    ['POST', ['v1']],
    ['POST', []],
    ['POST', ['v1%2Fsessions']],
    ['POST', ['v1', '..', 'sessions']],
    ['POST', ['v1', '%2e%2e', 'sessions']],
    ['POST', ['v1', 'admin%2F..%2Fsessions']],
    ['POST', ['v1', 'sessions%252F']],
    ['POST', ['v1', 'sessions%00']],
    ['POST', ['v1', 'sessions%']],
    ['POST', ['v1', 'SESSIONS']],
    ['POST', ['v1', 'sessions', '']],
    ['POST', ['http:', '', 'evil.test', 'v1', 'sessions']],
    ['POST', ['%2F%2Fevil.test', 'v1', 'sessions']],
    ['GET', ['v1', 'sessions']],
    ['GET', ['v1', 'session']],
    ['DELETE', ['v1', 'session']],
    ['PATCH', ['v1', 'sessions']],
    ['DELETE', ['v1', 'user', 'second-factor']],
    ['GET', ['v1', 'user', 'second-factor']],
    ['POST', ['v1', 'user']],
    ['POST', ['v1', 'user', 'recovery-codes']],
    ['POST', ['v1', 'user%2Fsecond-factor']],
  ])('refuses %s %j without asking auth-engine', async (method, path) => {
    const request = new Request('http://app.test/auth-engine/x', {
      method,
      headers: { origin: 'http://app.test', host: 'app.test' },
    });

    const response = await send(request, path);

    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });

  test.each([
    ['no Origin', { origin: '' }],
    ['the Origin of another host', { origin: 'http://evil.test' }],
    ['an Origin that is none', { origin: 'null' }],
  ])('refuses a request with %s', async (_, headers) => {
    const response = await send(post(headers as Record<string, string>));

    expect(response.status).toBe(403);
    expect(calls).toEqual([]);
  });

  test('takes the host that the proxy in front names last', async () => {
    json(401, { error: { code: 'invalid_credentials' } });

    await send(
      post({
        host: 'internal:3000',
        'x-forwarded-host': 'forged.test, app.test',
        origin: 'https://app.test',
      }),
    );

    expect(calls[0]!.headers['X-Forwarded-Host']).toBe('app.test');
  });

  test('passes no address on unless told that a proxy writes it', async () => {
    json(401, { error: { code: 'invalid_credentials' } });

    await send(post({ 'x-forwarded-for': '203.0.113.9' }));

    expect(calls[0]!.headers).not.toHaveProperty('X-Forwarded-For');
  });

  test('passes X-Forwarded-For on as it is behind a proxy', async () => {
    json(401, { error: { code: 'invalid_credentials' } });

    await send(post({ 'x-forwarded-for': 'forged, 203.0.113.9' }), undefined, {
      trustForwardedFor: true,
    });

    expect(calls[0]!.headers['X-Forwarded-For']).toBe('forged, 203.0.113.9');
  });

  test('a token in the body never reaches the page, and its Session is ended', async () => {
    json(201, { user_id: 'usr_1', session_token: 'st_leak' }, { 'set-cookie': session });
    empty(204);

    const response = await send(post());

    const text = await response.text();
    expect(response.status).toBe(502);
    expect(JSON.parse(text)).toEqual({ error: { code: 'sign_in_unavailable' } });
    expect(text + JSON.stringify([...response.headers])).not.toContain('st_');
    expect(calls[1]).toMatchObject({
      url: 'http://auth.internal:8080/v1/session',
      method: 'DELETE',
      headers: { 'X-Auth-Engine-Key': 'pk_test', Authorization: 'Bearer st_leak' },
    });
    expect(logged()).toMatch(/session_cookie.*AUTH_ENGINE_TRUSTED_PROXIES/s);
    expect(logged()).not.toContain('st_leak');
  });

  test('says so when the Session could not be ended either', async () => {
    json(201, { user_id: 'usr_1', session_token: 'st_leak' });

    const response = await send(post());

    expect(response.status).toBe(502);
    expect(logged()).toMatch(/could not be ended/);
    expect(logged()).not.toContain('st_leak');
  });

  test.each([
    ['a Session with no cookie', () => json(201, { user_id: 'usr_1' })],
    ['a redirect', () => empty(302)],
    ['a page instead of JSON', () => answers.push(() => new Response('<html>', { status: 200 }))],
  ])('%s is not passed on', async (_, answer) => {
    answer();

    const response = await send(post());

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: { code: 'sign_in_unavailable' } });
  });

  test('a gateway that answers for an auth-engine it cannot reach is unreachable', async () => {
    answers.push(() => new Response('<html>', { status: 502 }));

    const response = await send(post());

    expect([response.status, await response.json()]).toEqual([
      503,
      { error: { code: 'unreachable' } },
    ]);
  });

  test('an auth-engine that does not answer is unreachable', async () => {
    const response = await send(post());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'unreachable' } });
    expect(logged()).toMatch(/could not be reached/);
  });

  test('a refusal that is a matter of setup is told to the developer', async () => {
    json(403, { error: { code: 'origin_not_allowed' } });

    await send(post());

    expect(logged()).toMatch(/origin_not_allowed.*Allowed URLs.*AUTH_ENGINE_TRUSTED_PROXIES/s);
  });

  test('a body that is too large is not forwarded', async () => {
    const response = await send(post({}, 'x'.repeat(70_000)));

    expect(response.status).toBe(413);
    expect(calls).toEqual([]);
  });
});

describe('the route, asked for a code', () => {
  const body = '{"email":"ada@example.com","language":"th"}';
  const ask = (extra: Record<string, string> = {}) =>
    send(post(extra, body), ['v1', 'sign-in-codes']);

  test('forwards the request, and answers 202 with no body', async () => {
    empty(202);

    const response = await ask();

    expect(calls).toMatchObject([
      { url: 'http://auth.internal:8080/v1/sign-in-codes', method: 'POST', body },
    ]);
    expect([response.status, await response.text()]).toEqual([202, '']);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  test('counts by the same address as a password does', async () => {
    empty(202);

    await send(post({ 'x-forwarded-for': '203.0.113.9' }, body), ['v1', 'sign-in-codes'], {
      trustForwardedFor: true,
    });

    expect(calls[0]!.headers['X-Forwarded-For']).toBe('203.0.113.9');
  });

  test('passes on the SMS limit, with a wait only where there is one', async () => {
    json(429, { error: { code: 'sms_limit_reached' } });

    const response = await ask();

    expect(response.status).toBe(429);
    expect(response.headers.has('retry-after')).toBe(false);
    expect(await response.json()).toEqual({ error: { code: 'sms_limit_reached' } });
  });

  test.each(['smtp_sender_not_configured', 'http_sender_not_configured'])(
    '%s is told to the developer',
    async (code) => {
      json(409, { error: { code } });

      await ask();

      expect(logged()).toMatch(/Sender/);
    },
  );

  test.each([200, 201, 204])('an empty %s is not passed on', async (status) => {
    empty(status);

    expect((await ask()).status).toBe(502);
  });

  test('an empty 202 is not an answer to a sign-in', async () => {
    empty(202);

    expect((await send(post())).status).toBe(502);
  });

  test.each([
    ['GET', ['v1', 'sign-in-codes']],
    ['POST', ['v1', 'sign-in-codes', 'x']],
    ['GET', ['v1', 'sign-in-options']],
  ])('refuses %s %j', async (method, path) => {
    const request = new Request('http://app.test/auth-engine/x', {
      method,
      headers: { origin: 'http://app.test', host: 'app.test' },
    });

    expect((await send(request, path)).status).toBe(404);
    expect(calls).toEqual([]);
  });
});

describe('the route of an Enrolment', () => {
  const start = ['v1', 'user', 'second-factor'];
  const confirm = [...start, 'confirmation'];
  const codes = ['AAAAA-22222', 'BBBBB-33333'];
  const enrol = (path: string[], body: object, headers: Record<string, string> = {}) =>
    send(post(headers, JSON.stringify(body)), path);
  const confirmation = () =>
    enrol(confirm, { pending_sign_in_token: 'psi_1', totp_code: '123456' });

  test.each([start, confirm])(
    'the Session cookie of somebody else is not sent with %s %s',
    async (...path) => {
      json(401, { error: { code: 'invalid_credentials' } });

      await enrol(path, { pending_sign_in_token: 'psi_1' }, { cookie: `${cookie}=st_old` });

      expect(calls[0]!.url).toBe(`http://auth.internal:8080/${path.join('/')}`);
      expect(calls[0]!.headers).not.toHaveProperty('Cookie');
      expect(calls[0]!.headers).not.toHaveProperty('Authorization');
    },
  );

  test('the secret is passed on to the page', async () => {
    const enrolment = { secret: 'ABCD', otpauth_url: 'otpauth://totp/x', expires_at: 'later' };
    json(201, { ...enrolment, extra: 'no' });

    const response = await enrol(start, { pending_sign_in_token: 'psi_1' });

    expect([response.status, await response.json()]).toEqual([201, enrolment]);
  });

  test('the Recovery Codes come with the cookie of the Session', async () => {
    json(201, { user_id: 'usr_1', recovery_codes: codes }, { 'set-cookie': session });

    const response = await confirmation();

    expect(await response.json()).toEqual({ user_id: 'usr_1', recovery_codes: codes });
    expect(response.headers.getSetCookie()).toEqual([session]);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  test('where an Identifier is missing they come with no Session and so no cookie', async () => {
    const pending = {
      pending_sign_in_token: 'psi_1',
      expires_at: 'later',
      requires: 'identifier',
      missing_identifier_kinds: ['phone'],
      recovery_codes: codes,
    };
    json(201, pending);

    const response = await confirmation();

    expect([response.status, await response.json()]).toEqual([201, pending]);
  });

  test.each([
    ['a token in the body', { user_id: 'usr_1', recovery_codes: codes, session_token: 'st_leak' }],
    [
      'a token beside a Pending Sign-in',
      { pending_sign_in_token: 'psi_1', recovery_codes: codes, session_token: 'st_leak' },
    ],
  ])('%s never reaches the page, and its Session is ended', async (_, body) => {
    json(201, body);
    empty(204);

    const response = await confirmation();

    const text = await response.text();
    expect(response.status).toBe(502);
    expect(JSON.parse(text)).toEqual({ error: { code: 'sign_in_unavailable' } });
    expect(text + JSON.stringify([...response.headers])).not.toContain('st_');
    expect(calls[1]).toMatchObject({
      method: 'DELETE',
      headers: { Authorization: 'Bearer st_leak' },
    });
    expect(logged()).not.toContain('st_leak');
    expect(logged()).not.toContain(codes[0]);
  });

  test.each([
    ['a Session with no cookie', 201, { user_id: 'usr_1', recovery_codes: codes }],
    ['the answer to a Session that enrols, which is not forwarded', 200, { recovery_codes: codes }],
  ])('%s is not passed on', async (_, status, body) => {
    json(status, body);

    const response = await confirmation();

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(codes[0]);
  });
});

describe('getSession', () => {
  const details = {
    user_id: 'usr_1',
    authenticated_at: '2026-01-01T00:00:00Z',
    methods: ['password'],
  };
  const auth = createAuthEngine(options);

  test('asks with the token in Authorization', async () => {
    jar.value = 'st_1';
    json(200, details);

    expect(await auth.getSession()).toEqual(details);
    expect(calls[0]).toMatchObject({
      url: 'http://auth.internal:8080/v1/session',
      method: 'GET',
      headers: { 'X-Auth-Engine-Key': 'pk_test', Authorization: 'Bearer st_1' },
    });
  });

  test.each([undefined, '', 'not a token', 'a\r\nb'])(
    'with the cookie %j nobody is signed in, and nothing is asked',
    async (value) => {
      jar.value = value;

      expect(await auth.getSession()).toBeNull();
      expect(calls).toEqual([]);
    },
  );

  test('a Session that ended is null', async () => {
    jar.value = 'st_1';
    json(401, { error: { code: 'invalid_session' } });

    expect(await auth.getSession()).toBeNull();
  });

  test.each([
    ['unreachable', () => {}],
    ['unauthenticated', () => json(401, { error: { code: 'unauthenticated' } })],
    ['unavailable', () => json(503, { error: { code: 'unavailable' } })],
  ])('%s is an error and not "signed out"', async (code, answer) => {
    jar.value = 'st_1';
    answer();

    await expect(auth.getSession()).rejects.toMatchObject({ code });
  });
});

describe('signOut', () => {
  const auth = createAuthEngine(options);
  const removed = [
    cookie,
    '',
    { maxAge: 0, path: '/', secure: true, httpOnly: true, sameSite: 'lax' },
  ];

  test('ends the Session and removes the cookie', async () => {
    jar.value = 'st_1';
    empty(204);

    await auth.signOut();

    expect(calls[0]).toMatchObject({
      method: 'DELETE',
      headers: { Authorization: 'Bearer st_1' },
    });
    expect(jar.set.mock.calls).toEqual([removed]);
  });

  test('removes the cookie of a Session that had ended', async () => {
    jar.value = 'st_1';
    json(401, { error: { code: 'invalid_session' } });

    await auth.signOut();

    expect(jar.set.mock.calls).toEqual([removed]);
  });

  test('keeps the cookie when the Session could not be ended', async () => {
    jar.value = 'st_1';

    await expect(auth.signOut()).rejects.toMatchObject({ code: 'unreachable' });
    expect(jar.set).not.toHaveBeenCalled();
  });

  test('does nothing for somebody who is not signed in', async () => {
    await auth.signOut();

    expect(calls).toEqual([]);
  });
});

describe('appName and logo', () => {
  test.each(['/logo.svg', 'https://cdn.example.com/logo.png', 'http://localhost:3000/logo.svg'])(
    'the logo %s is taken',
    (logo) => {
      expect(() => createAuthEngine({ ...options, appName: 'Acme', logo })).not.toThrow();
    },
  );

  test.each([
    '//host/x',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'ftp://host/x',
    'http:host/x',
    'https://',
    'logo.svg',
    '/\\host/x',
    '',
    ' ',
  ])('the logo %j is refused', (logo) => {
    expect(() => createAuthEngine({ ...options, logo })).toThrow(/^createAuthEngine: `logo`/);
  });

  test.each(['', '  \t'])('the appName %j is refused', (appName) => {
    expect(() => createAuthEngine({ ...options, appName })).toThrow(/^createAuthEngine: `appName`/);
  });
});

describe('the warning about trustForwardedFor', () => {
  const warned = () => vi.mocked(console.warn).mock.calls;
  const signIn = (extra: Partial<AuthEngineOptions> = {}) => {
    json(401, { error: { code: 'invalid_credentials' } });
    return send(post({ 'x-forwarded-for': '203.0.113.9' }), undefined, extra);
  };

  beforeEach(() => {
    // Kept for the whole process, which each of these tests takes to be a new one.
    Reflect.deleteProperty(globalThis, Symbol.for('@katipwork/auth-engine-nextjs:warned'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test('is written once, at the first sign-in, when nothing was decided', async () => {
    createAuthEngine(options);
    expect(warned()).toEqual([]);

    await signIn();
    await signIn();

    expect(warned()).toHaveLength(1);
    const [text] = warned()[0]!;
    expect(text).toMatch(
      /counted as one address.*`trustForwardedFor: true`.*`trustForwardedFor: false`.*README/s,
    );
    expect(text).not.toMatch(/203\.0\.113|ada@|pk_test|auth\.internal/);
  });

  test.each([true, false])('is not written when it is %s', async (trustForwardedFor) => {
    await signIn({ trustForwardedFor });

    expect(warned()).toEqual([]);
  });

  test('is not written outside production', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await signIn();

    expect(warned()).toEqual([]);
  });

  test('is not written for a request that is not forwarded', async () => {
    await send(post({ origin: 'http://evil.test' }));

    expect(warned()).toEqual([]);
  });
});

describe('the route of a missing Identifier', () => {
  const add = ['v1', 'user', 'identifiers'];
  const id = 'idn_01jf3k8m2q9x7v5b4n6c8d0e1f';
  const verify = [...add, id, 'verification'];
  const call = (path: string[], headers: Record<string, string> = {}) =>
    send(post(headers, JSON.stringify({ pending_sign_in_token: 'psi_1' })), path);
  const pending = {
    pending_sign_in_token: 'psi_1',
    expires_at: 'later',
    requires: 'identifier',
    missing_identifier_kinds: ['phone'],
  };

  test.each([add, verify])(
    'the Session cookie of somebody else is not sent with %s %s %s',
    async (...path) => {
      json(401, { error: { code: 'invalid_credentials' } });

      const response = await call(path, { cookie: `${cookie}=st_old` });

      expect(response.status).toBe(401);
      expect(calls[0]!.url).toBe(`http://auth.internal:8080/${path.join('/')}`);
      expect(calls[0]!.headers).not.toHaveProperty('Cookie');
      expect(calls[0]!.headers).not.toHaveProperty('Authorization');
    },
  );

  test('of a code that was asked for, the id alone is passed on', async () => {
    json(202, { identifier_id: id, extra: 'no' });

    const response = await call(add);

    expect([response.status, await response.json()]).toEqual([202, { identifier_id: id }]);
  });

  test('a Pending Sign-in that goes on is passed on', async () => {
    json(200, { ...pending, extra: 'no' });

    const response = await call(verify);

    expect([response.status, await response.json()]).toEqual([200, pending]);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test('the Session is given as a cookie', async () => {
    json(201, { user_id: 'usr_1', extra: 'no' }, { 'set-cookie': session });

    const response = await call(verify);

    expect(await response.json()).toEqual({ user_id: 'usr_1' });
    expect(response.headers.getSetCookie()).toEqual([session]);
  });

  test('a token in the body never reaches the page, and its Session is ended', async () => {
    json(201, { user_id: 'usr_1', session_token: 'st_leak' });
    empty(204);

    const response = await call(verify);

    const text = await response.text();
    expect(response.status).toBe(502);
    expect(text + JSON.stringify([...response.headers])).not.toContain('st_');
    expect(calls[1]).toMatchObject({
      method: 'DELETE',
      headers: { Authorization: 'Bearer st_leak' },
    });
  });

  test('a Session without a cookie is none', async () => {
    json(201, { user_id: 'usr_1' });

    expect((await call(verify)).status).toBe(502);
  });

  test('the id is sent upstream as it was matched', async () => {
    json(401, { error: { code: 'invalid_credentials' } });

    await call([...add, id.replace('i', '%69'), 'verification']);

    expect(calls[0]!.url).toBe(`http://auth.internal:8080/${verify.join('/')}`);
  });

  test.each([
    '',
    '.',
    '..',
    '%2e%2e',
    'idn_',
    `${id}/..`,
    `${id}%2F..`,
    `${id}%252F`,
    `${id}.`,
    `${id}%00`,
    `${id}%0A`,
    `${id}0`,
    id.slice(0, -1),
    id.toUpperCase(),
    id.replace('idn_', 'usr_'),
    `${id.slice(0, -1)}u`,
    `%${id}`,
  ])('refuses the id %j without asking auth-engine', async (segment) => {
    const response = await call([...add, segment, 'verification']);

    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });

  test.each([
    [['v1', 'user', 'identifiers', id]],
    [['v1', 'user', 'identifiers', id, 'code']],
    [['v1', 'user', 'identifiers', id, 'primary']],
    [[...verify, 'x']],
  ])('refuses %j', async (path) => {
    expect((await call(path)).status).toBe(404);
    expect(calls).toEqual([]);
  });
});

describe('the route of a registration', () => {
  const call = (path: string, extra: Record<string, string> = {}) =>
    send(post({ cookie: `${cookie}=st_old`, ...extra }, '{}'), ['v1', path]);
  const verifications = ['email-verifications', 'phone-verifications'];

  test('forwards a registration with no cookie, and passes on the challenge alone', async () => {
    json(202, { challenge_id: 'chl_1', expires_at: '2030-01-01T00:00:00Z', other: 'x' });

    const response = await call('users');

    expect(calls[0]!.url).toBe('http://auth.internal:8080/v1/users');
    expect(calls[0]!.headers['Cookie']).toBeUndefined();
    expect([response.status, await response.json()]).toEqual([
      202,
      { challenge_id: 'chl_1', expires_at: '2030-01-01T00:00:00Z' },
    ]);
  });

  test.each(['email-verification-codes', 'phone-verification-codes'])(
    '%s answers 202 with no body',
    async (path) => {
      empty(202);

      const response = await call(path);

      expect([response.status, await response.text()]).toEqual([202, '']);
      expect(calls[0]!.headers['Cookie']).toBeUndefined();
    },
  );

  test.each(verifications)('%s starts a Session, as a cookie', async (path) => {
    json(200, { user_id: 'usr_1' }, [['set-cookie', session]]);

    const response = await call(path);

    expect(calls[0]!.headers['Cookie']).toBeUndefined();
    expect(response.headers.getSetCookie()).toEqual([session]);
    expect(await response.json()).toEqual({ user_id: 'usr_1' });
  });

  test.each(verifications)('%s passes on a Pending Sign-in, with no cookie', async (path) => {
    const pending = {
      pending_sign_in_token: 'psi_1',
      expires_at: '2030-01-01T00:00:00Z',
      requires: 'enrolment',
    };
    json(200, pending);

    expect(await (await call(path)).json()).toEqual(pending);
  });

  test.each(verifications)(
    'a token in the body of %s never reaches the page, and its Session is ended',
    async (path) => {
      json(200, { user_id: 'usr_1', session_token: 'st_leaked' });
      empty(204);

      const response = await call(path);

      expect(response.status).toBe(502);
      expect(await response.text()).not.toContain('st_leaked');
      expect(calls[1]).toMatchObject({
        method: 'DELETE',
        headers: { Authorization: 'Bearer st_leaked' },
      });
    },
  );

  test.each(verifications)('%s with a Session and no cookie is none', async (path) => {
    json(200, { user_id: 'usr_1' });

    expect((await call(path)).status).toBe(502);
  });

  test.each([
    'invalid_traits',
    'trait_not_user_managed',
    'traits_schema_not_set',
    'traits_too_large',
    'verification_link_not_configured',
  ])('tells the developer of %s, and no value', async (code) => {
    const violations = [{ pointer: '/nickname', reason: 'ada@example.com' }];
    json(400, { error: { code, violations } });

    const response = await call('users');

    expect(await response.json()).toEqual({ error: { code } });
    expect(logged()).toContain(code);
    expect(logged()).not.toContain('nickname');
    expect(logged()).not.toContain('ada@example.com');
  });
});
