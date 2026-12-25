import { expect, test } from 'vitest';
import { AuthEngineError, createClient } from './client.js';
import { createNewPasswordFlow, createResetRequestFlow } from './password-reset.js';

/** A client whose auth-engine answers with these, one after another. */
const answering = (...answers: [number, object?, Record<string, string>?][]) => {
  const sent: { path: string; body: unknown }[] = [];
  const client = createClient({
    baseUrl: '',
    headers: {},
    fetch: async (path, init) => {
      sent.push({ path, body: init.body && JSON.parse(init.body) });
      const [status, body, headers = {}] = answers.shift()!;
      return {
        status,
        headers: { get: (name) => headers[name] ?? null },
        text: async () => (body ? JSON.stringify(body) : ''),
      };
    },
  });
  return { client, sent };
};
const refused = (code: string, status = 400, headers?: Record<string, string>) =>
  [status, { error: { code } }, headers] as [number, object, Record<string, string>?];

test('a link that was asked for may be asked for again after five minutes', async () => {
  const { client, sent } = answering([202]);
  const flow = createResetRequestFlow(client, () => 1000);

  await flow.request('ada@example.com', 'th');

  expect(flow.getState()).toEqual({
    status: 'ready',
    sent: { email: 'ada@example.com', again: 301_000 },
  });
  expect(sent).toEqual([
    { path: '/password-reset-requests', body: { email: 'ada@example.com', language: 'th' } },
  ]);
  flow.reset();
  expect(flow.getState()).toEqual({ status: 'ready' });
});

test.each([
  [refused('identifier_not_found', 404), { kind: 'unknown_address' }],
  [refused('rate_limited', 429, { 'Retry-After': '90' }), { kind: 'wait', seconds: 90 }],
  [refused('unreachable', 503), { kind: 'unreachable' }],
  [refused('captcha_required'), { kind: 'not_available' }],
  [refused('password_reset_link_not_configured', 409), { kind: 'not_available' }],
])('a request refused with %j sends nothing', async (answer, error) => {
  const { client } = answering(answer);
  const flow = createResetRequestFlow(client);

  await flow.request('ada@example.com', 'en');

  expect(flow.getState()).toEqual({ status: 'ready', error });
});

test('asking again too soon keeps the screen and counts down anew', async () => {
  const { client } = answering([202], refused('rate_limited', 429, { 'Retry-After': '90' }));
  let time = 1000;
  const flow = createResetRequestFlow(client, () => time);
  await flow.request('ada@example.com', 'en');
  time = 301_000;

  await flow.request('ada@example.com', 'en');

  expect(flow.getState()).toEqual({
    status: 'ready',
    error: { kind: 'wait', seconds: 90 },
    sent: { email: 'ada@example.com', again: 391_000 },
  });
});

test('an address that was just asked for is not asked for again, and keeps its wait', async () => {
  const { client, sent } = answering([202]);
  let time = 1000;
  const flow = createResetRequestFlow(client, () => time);
  await flow.request('ada@example.com', 'en');
  flow.reset();
  time = 61_000;

  await flow.request('ada@example.com', 'en');

  expect(sent).toHaveLength(1);
  expect(flow.getState()).toEqual({
    status: 'ready',
    sent: { email: 'ada@example.com', again: 301_000 },
  });
});

test('an address found to be unknown when asked again goes back to its field', async () => {
  const { client } = answering([202], refused('identifier_not_found', 404));
  let time = 0;
  const flow = createResetRequestFlow(client, () => time);
  await flow.request('ada@example.com', 'en');
  time = 300_000;

  await flow.request('ada@example.com', 'en');

  expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'unknown_address' } });
});

test.each(['password_too_short', 'password_too_long', 'password_breached'])(
  'a password refused with %s leaves the token to be used with another',
  async (code) => {
    const { client, sent } = answering(refused(code), [204]);
    const flow = createNewPasswordFlow(client, 'the-token');

    await flow.submit('first');
    expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'password', code } });

    await flow.submit('second');
    expect(flow.getState()).toEqual({ status: 'done' });
    expect(sent.at(-1)).toEqual({
      path: '/password-resets',
      body: { token: 'the-token', password: 'second' },
    });
  },
);

test('a token that does not work is the end of the page', async () => {
  const { client } = answering(refused('invalid_reset_token'));
  const flow = createNewPasswordFlow(client, 'the-token');

  await flow.submit('a password');

  expect(flow.getState()).toEqual({ status: 'expired' });
});

test('without a token there is nothing to send', () => {
  const flow = createNewPasswordFlow(answering().client, undefined);

  expect(flow.getState()).toEqual({ status: 'no_link' });
});

test('one password is sent at a time, so that a second click cannot lose the first', async () => {
  const { client, sent } = answering([204]);
  const flow = createNewPasswordFlow(client, 'the-token');

  await Promise.all([flow.submit('a password'), flow.submit('a password')]);

  expect(sent).toHaveLength(1);
  expect(flow.getState()).toEqual({ status: 'done' });
});

test('the error of the client is the one of this library', async () => {
  const { client } = answering(refused('invalid_reset_token'));

  await expect(client.resetPassword({ token: 't', password: 'p' })).rejects.toThrow(
    AuthEngineError,
  );
});
