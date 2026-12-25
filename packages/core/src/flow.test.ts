import { expect, test } from 'vitest';
import { AuthEngineError, type Client, type SignInResult } from './client.js';
import { createSignInFlow } from './flow.js';

const credentials = { email: 'ada@example.com', password: 'secret' };

const client = (signIn: () => Promise<SignInResult>) => ({ signIn }) as unknown as Client;
const refusing = (code: string, retryAfter?: number) =>
  client(async () => {
    throw new AuthEngineError(code, 400, retryAfter);
  });

test('from ready through submitting to signed in, telling each subscriber', async () => {
  const flow = createSignInFlow(client(async () => ({ status: 'signed_in' })));
  const seen: string[] = [flow.getState().status];
  const unsubscribe = flow.subscribe(() => seen.push(flow.getState().status));

  await flow.submitPassword(credentials);

  expect(seen).toEqual(['ready', 'submitting', 'signed_in']);
  unsubscribe();
});

test('a Pending Sign-in is a step of its own', async () => {
  const pending = {
    pending_sign_in_token: 'psi_1',
    expires_at: 'later',
    requires: 'second_factor' as const,
  };
  const flow = createSignInFlow(client(async () => ({ status: 'pending', pending })));

  await flow.submitPassword(credentials);

  expect(flow.getState()).toEqual({ status: 'pending', pending });
});

test.each([
  ['invalid_credentials', undefined, { kind: 'wrong_credentials' }],
  ['rate_limited', 90, { kind: 'wait', seconds: 90 }],
  ['unreachable', undefined, { kind: 'unreachable' }],
  ['unavailable', undefined, { kind: 'unreachable' }],
  ['origin_not_allowed', undefined, { kind: 'not_available' }],
  ['sign_in_unavailable', undefined, { kind: 'not_available' }],
])('a refusal with %s leaves the form with its error', async (code, retryAfter, error) => {
  const flow = createSignInFlow(refusing(code, retryAfter));

  await flow.submitPassword(credentials);

  expect(flow.getState()).toEqual({ status: 'ready', error });
});

test('one submission at a time, and none after signing in', async () => {
  let calls = 0;
  const flow = createSignInFlow(
    client(async () => {
      calls += 1;
      return { status: 'signed_in' };
    }),
  );

  await Promise.all([flow.submitPassword(credentials), flow.submitPassword(credentials)]);
  await flow.submitPassword(credentials);

  expect(calls).toBe(1);
});

test('it can begin with an error, which the next submission clears', async () => {
  const flow = createSignInFlow(
    client(() => new Promise(() => {})),
    { kind: 'unreachable' },
  );
  expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'unreachable' } });

  void flow.submitPassword(credentials);

  expect(flow.getState()).toEqual({ status: 'submitting' });
});

test('a second step that is given up goes back to the form, with why when there is a why', async () => {
  const pending = {
    pending_sign_in_token: 'psi_1',
    expires_at: 'later',
    requires: 'second_factor' as const,
  };
  const flow = createSignInFlow(client(async () => ({ status: 'pending', pending })));
  await flow.submitPassword(credentials);
  flow.restart({ kind: 'ended' });
  expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'ended' } });

  await flow.submitPassword(credentials);
  flow.restart();
  expect(flow.getState()).toEqual({ status: 'ready' });
});
