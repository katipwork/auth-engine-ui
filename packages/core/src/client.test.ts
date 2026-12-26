import { expect, test } from 'vitest';
import { AuthEngineError, createClient, type Fetch } from './client.js';

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

const answering = (status: number, body?: unknown, headers: Record<string, string> = {}) => {
  const sent: Sent[] = [];
  const fetch: Fetch = async (url, init) => {
    sent.push({ url, method: init.method, headers: init.headers, body: init.body });
    return {
      status,
      headers: { get: (name) => headers[name.toLowerCase()] ?? null },
      text: async () =>
        typeof body === 'string' ? body : body === undefined ? '' : JSON.stringify(body),
    };
  };
  const client = createClient({
    baseUrl: 'https://auth.test/v1',
    headers: { 'X-Key': 'k' },
    fetch,
  });
  return { client, sent };
};

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('It did not fail.');
    },
    (error: unknown) => error as AuthEngineError,
  );

test('a refusal carries the code of the error envelope', async () => {
  const { client } = answering(401, { error: { code: 'invalid_session', message: 'No.' } });

  const error = await failure(client.getSession('st_1'));
  expect(error).toBeInstanceOf(AuthEngineError);
  expect([error.status, error.code, error.retryAfter]).toEqual([401, 'invalid_session', undefined]);
});

test('a wait carries Retry-After in seconds', async () => {
  const { client } = answering(429, { error: { code: 'rate_limited' } }, { 'retry-after': '120' });

  expect((await failure(client.getSignInOptions())).retryAfter).toBe(120);
});

test('no answer at all is unreachable', async () => {
  const client = createClient({
    baseUrl: 'https://auth.test/v1',
    headers: {},
    fetch: async () => {
      throw new TypeError('fetch failed');
    },
  });

  expect((await failure(client.getSignInOptions())).code).toBe('unreachable');
});

test('a server error that is not of auth-engine is unreachable, another answer is unexpected', async () => {
  expect((await failure(answering(502, '<html>').client.getSignInOptions())).code).toBe(
    'unreachable',
  );
  expect((await failure(answering(200, '<html>').client.getSignInOptions())).code).toBe(
    'unexpected_response',
  );
  expect((await failure(answering(302).client.getSignInOptions())).code).toBe(
    'unexpected_response',
  );
});

test('a Session is checked and ended with its token in Authorization', async () => {
  const details = { user_id: 'usr_1', authenticated_at: 'now', methods: ['password'] };
  const checked = answering(200, details);
  const ended = answering(204);

  expect(await checked.client.getSession('st_1')).toEqual(details);
  await ended.client.signOut('st_1');

  expect([...checked.sent, ...ended.sent].map((s) => [s.method, s.url, s.headers])).toEqual([
    ['GET', 'https://auth.test/v1/session', { 'X-Key': 'k', Authorization: 'Bearer st_1' }],
    ['DELETE', 'https://auth.test/v1/session', { 'X-Key': 'k', Authorization: 'Bearer st_1' }],
  ]);
});

test('an answer with nothing in it is a success of no call that reads', async () => {
  const { client } = answering(202);

  expect((await failure(client.getSignInOptions())).code).toBe('unexpected_response');
});

test('a logout request is read and answered by its challenge', async () => {
  const request = { challenge: 'ogc_1', subject: null, client: null, rp_initiated: true };
  const read = answering(200, request);
  expect(await read.client.getLogoutRequest('ogc_1')).toEqual(request);
  expect(read.sent[0]).toMatchObject({
    url: 'https://auth.test/v1/oauth2/logout-requests/ogc_1',
    method: 'GET',
  });

  for (const [answer, path] of [
    ['acceptLogoutRequest', 'accept'],
    ['rejectLogoutRequest', 'reject'],
  ] as const) {
    const { client, sent } = answering(200, { redirect_to: 'https://app.test/out?a=%2F' });
    expect(await client[answer]('ogc_1')).toBe('https://app.test/out?a=%2F');
    expect(sent[0]).toMatchObject({
      url: `https://auth.test/v1/oauth2/logout-requests/ogc_1/${path}`,
      method: 'POST',
      body: undefined,
    });
  }
});

test('an answer to a logout request that names no address is not one', async () => {
  const { client } = answering(200, {});
  expect((await failure(client.acceptLogoutRequest('ogc_1'))).code).toBe('unexpected_response');
});
