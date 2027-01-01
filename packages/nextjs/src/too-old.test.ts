// An auth-engine that is older than the library needs, told by what it answers and by no version
// number: each release answers the same request in its own way.
import { consentMessages, messages, signOutMessages } from '@katipwork/auth-engine-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Consent } from './flow-consent.js';
import { FlowError } from './flow-error.js';
import { SignIn } from './flow-sign-in.js';
import { SignOut } from './flow-sign-out.js';
import { createAuthEngine } from './server.js';

vi.mock('next/server.js', () => ({ connection: async () => {} }));
vi.mock('next/headers.js', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const failure = (code: string) =>
  Response.json({ error: { code, message: code } }, { status: 404 });
const options = { session_cookie: 'enabled', default_language: 'en' };

/** The answers of an auth-engine, by a part of the path. What is not named is not there. */
function engine(answers: Record<string, () => Response>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(new URL(url).pathname);
    const found = Object.entries(answers).find(([path]) => url.includes(path));
    return found ? found[1]() : failure('not_found');
  });
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const auth = createAuthEngine({
    url: 'http://auth.internal:8080',
    publishableKey: 'pk_test',
    tenantId: 'tnt_abc',
  });
  return { auth, asked, log: () => logged.mock.calls.join('\n') };
}

const noQuery = () => Promise.resolve({});
const html = async (page: unknown) => renderToStaticMarkup((await page) as never);

// 0.3.0 and older.
const withoutOptions = {};
// 0.4.0.
const withoutFlows = { '/sign-in-options': () => Response.json(options) };

describe.each([
  ['with no sign-in options', withoutOptions],
  ['with no Browser Flows', withoutFlows],
])('an auth-engine %s', (_, answers) => {
  test('shows that signing in is not available, and sends the browser nowhere', async () => {
    const { auth, log } = engine(answers);

    const page = await html(SignIn({ auth, searchParams: noQuery() }));

    expect(page).toContain(messages.en.notAvailable);
    expect(log()).toContain('auth-engine 0.10.0 or newer');
  });

  test('is named in the log where a page has a flow to read', async () => {
    const { auth, log } = engine(answers);

    const page = await html(SignIn({ auth, searchParams: Promise.resolve({ flow: 'flw_1' }) }));

    expect(page).toContain(messages.en.notAvailable);
    expect(log()).toContain('auth-engine 0.10.0 or newer');
  });
});

describe('an auth-engine with no sign-in options', () => {
  test('is not available on the consent page', async () => {
    const { auth, log } = engine(withoutOptions);

    const page = await html(
      Consent({ auth, searchParams: Promise.resolve({ consent_challenge: 'abc' }) }),
    );

    expect(page).toContain(consentMessages.en.notAvailable);
    expect(log()).toContain('auth-engine 0.10.0 or newer');
  });

  test('is not available on the sign-out page', async () => {
    const { auth, log } = engine(withoutOptions);

    const page = await html(
      SignOut({ auth, searchParams: Promise.resolve({ logout_challenge: 'abc' }) }),
    );

    expect(page).toContain(signOutMessages.en.notAvailable);
    expect(log()).toContain('auth-engine 0.10.0 or newer');
  });

  test('is named in the log by the error page', async () => {
    const { auth, log } = engine(withoutOptions);

    await html(FlowError({ auth, searchParams: noQuery() }));

    expect(log()).toContain('auth-engine 0.10.0 or newer');
  });
});

test('an auth-engine that has Browser Flows is asked for that once', async () => {
  const { auth, asked, log } = engine({
    ...withoutFlows,
    '/browser/flows/': () => failure('flow_not_found'),
  });

  for (let visit = 0; visit < 2; visit += 1) {
    await expect(SignIn({ auth, searchParams: noQuery() })).rejects.toThrow('NEXT_REDIRECT');
  }

  expect(asked.filter((path) => path.includes('/browser/flows/'))).toEqual([
    '/v1/tenants/tnt_abc/browser/flows/flw_00000000000000000000000000',
  ]);
  expect(log()).toBe('');
});
