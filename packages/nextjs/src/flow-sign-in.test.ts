import { messages } from '@katipwork/auth-engine-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SignIn } from './flow-sign-in.js';
import { SignUp } from './flow-sign-up.js';
import { createAuthEngine } from './server.js';

vi.mock('next/server.js', () => ({ connection: async () => {} }));
const incoming = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock('next/headers.js', () => ({ headers: async () => new Headers(incoming.headers) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  incoming.headers = {};
});

const failure = (status: number, code: string) =>
  Response.json({ error: { code, message: code } }, { status });

describe('a page without a flow', () => {
  /** What a browser gets for it, where it asks as `destination`. */
  const visit = (destination: string) => {
    incoming.headers = { 'sec-fetch-dest': destination };
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/browser/flows/')
        ? failure(404, 'flow_not_found')
        : Response.json({ session_cookie: 'enabled' }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const auth = createAuthEngine({
      url: 'http://auth.internal:8080',
      publishableKey: 'pk_test',
      tenantId: 'tnt_abc',
    });
    return SignIn({ auth, searchParams: Promise.resolve({}) });
  };

  test('redirects a browser that loads it', async () => {
    await expect(visit('document')).rejects.toThrow('NEXT_REDIRECT');
  });

  test('has a script load the address of auth-engine as a document', async () => {
    const page = await visit('empty');

    expect((page as { props: unknown }).props).toEqual({
      href: '/v1/tenants/tnt_abc/browser/sign-in',
    });
  });
});

test('a step that the pages do not know is said to need what is not supported', async () => {
  const auth = createAuthEngine({
    url: 'http://auth.internal:8080',
    publishableKey: 'pk_test',
    tenantId: 'tnt_abc',
    language: 'en',
  });
  const flow = {
    kind: 'sign_in',
    step: 'a_step_of_a_later_release',
    methods: [],
    action: 'http://app.test/v1/tenants/tnt_abc/browser/flows/flw_1',
    csrf_token: 'csrf',
    values: {},
    language: 'en',
  };
  vi.stubGlobal('fetch', async () => Response.json(flow));
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

  const page = SignIn({ auth, searchParams: Promise.resolve({ flow: 'flw_1' }) });
  const html = renderToStaticMarkup(await page);

  expect(html).toContain(messages.en.unsupportedStep);
  expect(html).toContain(messages.en.backToSignIn);
  expect(logged.mock.calls.join()).toContain('a_step_of_a_later_release');
});

// The flow of a tab that another tab has overtaken, as 0.5.1 answers it and as 0.5.0 does.
describe('a flow of a browser that has signed in elsewhere', () => {
  const signedInUrl = 'http://app.test/v1/tenants/tnt_abc/browser/sign-in?flow=flw_1';

  const read = (page: typeof SignIn, destination: string, answer: object) => {
    incoming.headers = { 'sec-fetch-dest': destination };
    vi.stubGlobal('fetch', async () =>
      Response.json({
        methods: [{ method: 'password', fields: [] }],
        action: 'http://app.test/v1/tenants/tnt_abc/browser/flows/flw_1',
        csrf_token: 'csrf',
        values: {},
        language: 'en',
        ...answer,
      }),
    );
    const auth = createAuthEngine({
      url: 'http://auth.internal:8080',
      publishableKey: 'pk_test',
      tenantId: 'tnt_abc',
    });
    return page({ auth, searchParams: Promise.resolve({ flow: 'flw_1' }) });
  };

  const steps = [
    ['sign in', SignIn, { kind: 'sign_in', step: 'credentials' }],
    ['a code', SignIn, { kind: 'sign_in', step: 'code' }],
    ['sign up', SignUp, { kind: 'sign_up', step: 'sign_up' }],
  ] as const;

  test.each(steps)('is sent on from the step to %s', async (_, page, flow) => {
    await expect(
      read(page, 'document', { ...flow, signed_in_url: signedInUrl }),
    ).rejects.toMatchObject({ digest: expect.stringContaining(`;${signedInUrl};`) });
  });

  test('has a script load the address of auth-engine as a document', async () => {
    const flow = { kind: 'sign_in', step: 'credentials', signed_in_url: signedInUrl };

    const page = await read(SignIn, 'empty', flow);

    expect((page as { props: unknown }).props).toEqual({ href: signedInUrl });
  });

  test('is drawn as before where auth-engine does not say so', async () => {
    const flow = { kind: 'sign_in', step: 'credentials' };

    const page = await read(SignIn, 'document', flow);
    const html = renderToStaticMarkup(page);

    expect(html).toContain('name="password"');
    expect(html).toContain('action="http://app.test/v1/tenants/tnt_abc/browser/flows/flw_1"');
  });
});
