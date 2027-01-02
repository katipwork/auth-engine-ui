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
};

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}
let calls: Call[];
let answers: (() => Response)[];
const json = (status: number, body: unknown) => {
  answers.push(() => Response.json(body, { status }));
};
const empty = (status: number) => {
  answers.push(() => new Response(null, { status }));
};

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

  test.each(['TH', 'US', 'GB'])('defaultCountry %s is one', (defaultCountry) => {
    expect(() => createAuthEngine({ ...options, defaultCountry })).not.toThrow();
  });

  test.each(['Asia/Bangkok', 'America/St_Johns', 'UTC'])('timeZone %s is one', (timeZone) => {
    expect(() => createAuthEngine({ ...options, timeZone })).not.toThrow();
  });

  test.each(['Bangkok', '+07:00', '', 'Asia/Nowhere'])('timeZone %j is refused', (timeZone) => {
    expect(() => createAuthEngine({ ...options, timeZone })).toThrow(/`timeZone`/);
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

  test('keeps the path of the url of auth-engine', async () => {
    jar.value = 'st_1';
    json(200, details);

    await createAuthEngine({ ...options, url: 'https://host.test/auth/' }).getSession();

    expect(calls[0]!.url).toBe('https://host.test/auth/v1/session');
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

describe('the words of Traits', () => {
  test.each([
    {},
    { first_name: {} },
    { first_name: { label: 'ชื่อ' } },
    { first_name: { label: { en: 'First name', th: 'ชื่อ' } } },
    { shirt_size: { choices: { S: { th: 'เล็ก' }, M: 'M' } } },
    { shirt_size: { description: { en: 'For the member gift', th: 'สำหรับของขวัญสมาชิก' } } },
  ])('%j is taken', (traits) => {
    expect(() => createAuthEngine({ ...options, traits })).not.toThrow();
  });

  test.each([
    ['first_name', /`traits` has to be/],
    [[], /`traits` has to be/],
    [{ a: 'A' }, /`traits.a` has to be/],
    [{ a: { title: 'A' } }, /`traits.a` has to be/],
    [{ a: { label: ' ' } }, /`traits.a.label` has to be/],
    [{ a: { label: {} } }, /`traits.a.label` has to be/],
    [{ a: { label: { fr: 'A' } } }, /`traits.a.label` has to be/],
    [{ a: { label: { en: 1 } } }, /`traits.a.label` has to be/],
    [{ a: { description: '' } }, /`traits.a.description` has to be/],
    [{ a: { description: { fr: 'A' } } }, /`traits.a.description` has to be/],
    [{ a: { choices: ['S'] } }, /`traits.a.choices` has to be/],
    [{ a: { choices: { S: '' } } }, /`traits.a.choices.S` has to be/],
  ])('%j is refused', (traits, said) => {
    const create = () => createAuthEngine({ ...options, traits: traits as never });
    expect(create).toThrow(said);
    expect(create).toThrow(/^createAuthEngine: /);
  });
});
