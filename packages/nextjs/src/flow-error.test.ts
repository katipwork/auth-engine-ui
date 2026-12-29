// What the page for errors says depends on whether somebody is signed in, which auth-engine says.
import { browserFlowMessages, signOutMessages, type Language } from '@katipwork/auth-engine-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FlowError } from './flow-error.js';
import { createAuthEngine } from './server.js';

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock('next/server.js', () => ({ connection: async () => {} }));
vi.mock('next/headers.js', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: () => (jar.value === undefined ? undefined : { value: jar.value }),
  }),
}));

let session: () => Response;
let asked: { path: string; authorization: string | undefined }[];
let logged: () => string;

beforeEach(() => {
  asked = [];
  jar.value = undefined;
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  logged = () => log.mock.calls.join('\n');
  vi.stubGlobal('fetch', async (url: string, init: { headers: Record<string, string> }) => {
    const { pathname } = new URL(url);
    asked.push({ path: pathname, authorization: init.headers['Authorization'] });
    if (pathname === '/v1/session') return session();
    return Response.json({ default_language: 'en' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const signedIn = () => Response.json({ user_id: 'usr_1' });
const ended = () =>
  Response.json({ error: { code: 'invalid_session', message: 'x' } }, { status: 401 });
const failing = () => new Response(null, { status: 503 });

async function page(error: string, language: Language = 'en') {
  const auth = createAuthEngine({
    url: 'http://auth.internal:8080',
    publishableKey: 'pk_test',
    tenantId: 'tnt_abc',
    language,
  });
  const searchParams = Promise.resolve({ error });
  return renderToStaticMarkup((await FlowError({ auth, searchParams })) as never);
}

const notSignedIn = browserFlowMessages.en.errorLead;

describe.each([
  ['nobody, with no cookie', undefined, signedIn],
  ['nobody, with a cookie of a Session that has ended', 'st_ended', ended],
])('for %s', (_, cookie, answer) => {
  test('the page is as it was', async () => {
    jar.value = cookie;
    session = answer;

    const drawn = await page('flow_not_found');

    expect(drawn).toContain(notSignedIn);
    expect(drawn).toContain(browserFlowMessages.en.over);
    expect(drawn).toContain(`>${browserFlowMessages.en.startAgain}</a>`);
  });
});

describe.each([
  ['somebody who is signed in', signedIn],
  // The words are true either way.
  ['somebody of whom auth-engine cannot say', failing],
])('for %s', (_, answer) => {
  beforeEach(() => {
    jar.value = 'st_mine';
    session = answer;
  });

  test.each(['en', 'th'] as const)('it does not speak of signing in, in %s', async (language) => {
    const words = browserFlowMessages[language];

    const drawn = await page('flow_not_found', language);

    expect(drawn).toContain(words.openAgain);
    expect(drawn).not.toContain(words.errorLead);
    expect(drawn).not.toContain(words.startAgain);
    expect(drawn).toContain(`>${signOutMessages[language].continueTo(undefined)}</a>`);
    expect(drawn).toContain('/browser/sign-in');
  });

  test('the Session token is for auth-engine only', async () => {
    const drawn = await page('rate_limited');

    expect(asked).toContainEqual({ path: '/v1/session', authorization: 'Bearer st_mine' });
    expect(drawn).not.toContain('st_mine');
    expect(logged()).not.toContain('st_mine');
  });
});
