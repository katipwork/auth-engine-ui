import { messages } from '@katipwork/auth-engine-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SignIn } from './flow-sign-in.js';
import { createAuthEngine } from './server.js';

vi.mock('next/server.js', () => ({ connection: async () => {} }));
const incoming = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock('next/headers.js', () => ({ headers: async () => new Headers(incoming.headers) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  incoming.headers = {};
});

describe('a page without a flow', () => {
  /** What a browser gets for it, where it asks as `destination`. */
  const visit = (destination: string) => {
    incoming.headers = { 'sec-fetch-dest': destination };
    vi.stubGlobal('fetch', async () => Response.json({ session_cookie: 'enabled' }));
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
