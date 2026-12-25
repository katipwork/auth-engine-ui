import { expect, test } from 'vitest';
import { AuthEngineError, type Client, type SignInResult } from './client.js';
import { createSignInFlow } from './flow.js';

const email = { email: 'ada@example.com' };
const link = { challengeId: 'chl_1', code: '123456' };

/** A client that writes down what it is asked, and refuses what it is told to. */
const fake = () => {
  const asked: unknown[] = [];
  let refusal: AuthEngineError | undefined;
  let result: SignInResult = { status: 'signed_in' };
  const answer = (body: unknown) => {
    asked.push(body);
    if (refusal) throw refusal;
  };
  return {
    asked,
    refuse(code?: string, retryAfter?: number) {
      refusal = code ? new AuthEngineError(code, 400, retryAfter) : undefined;
    },
    result(next: SignInResult) {
      result = next;
    },
    client: {
      async requestSignInCode(body: unknown) {
        answer(body);
      },
      async signIn(body: unknown) {
        answer(body);
        return result;
      },
    } as unknown as Client,
  };
};

const flowAt = (start = 1_000_000) => {
  const auth = fake();
  let now = start;
  const flow = createSignInFlow(auth.client, undefined, () => now);
  return { auth, flow, wait: (seconds: number) => (now += seconds * 1000) };
};

test('a code is asked for in the language of the page, and may be asked for again in a minute', async () => {
  const { auth, flow } = flowAt();

  await flow.requestCode(email, 'th');

  expect(auth.asked).toEqual([{ ...email, language: 'th' }]);
  expect(flow.getState()).toEqual({ status: 'ready', sent: { to: email, again: 1_060_000 } });
});

test.each([
  ['invalid_phone', { kind: 'invalid_phone' }],
  ['phone_not_allowed', { kind: 'phone_not_allowed' }],
  ['code_sign_in_disabled', { kind: 'not_available' }],
  ['unreachable', { kind: 'unreachable' }],
])('a first request refused with %s shows no screen for a code', async (code, error) => {
  const { auth, flow } = flowAt();
  auth.refuse(code);

  await flow.requestCode({ phone: '+66812345678' }, 'en');

  expect(flow.getState()).toEqual({ status: 'ready', error });
});

test.each([
  [3600, { kind: 'sms_limit', seconds: 3600 }],
  [undefined, { kind: 'sms_limit' }],
])('the SMS limit with Retry-After %s makes up no number', async (retryAfter, error) => {
  const { auth, flow } = flowAt();
  auth.refuse('sms_limit_reached', retryAfter);

  await flow.requestCode({ phone: '+66812345678' }, 'en');

  expect(flow.getState()).toEqual({ status: 'ready', error });
});

test('asked again and told to wait, the wait is the one auth-engine gave', async () => {
  const { auth, flow, wait } = flowAt();
  await flow.requestCode(email, 'en');
  wait(60);
  auth.refuse('rate_limited', 300);

  await flow.requestCode(email, 'en');

  expect(flow.getState()).toEqual({
    status: 'ready',
    error: { kind: 'wait', seconds: 300 },
    sent: { to: email, again: 1_360_000 },
  });
});

test('the code is returned with the address it was asked for, while the screen stays', async () => {
  const { auth, flow } = flowAt();
  await flow.requestCode(email, 'en');
  const seen: unknown[] = [];
  flow.subscribe(() => seen.push(flow.getState()));

  await flow.submitCode('123456');

  expect(auth.asked[1]).toEqual({ ...email, code: '123456' });
  expect(seen).toEqual([
    { status: 'submitting', sent: { to: email, again: 1_060_000 } },
    { status: 'signed_in', sent: { to: email, again: 1_060_000 } },
  ]);
});

test('every refused code is one kind of error, and the code can be tried again', async () => {
  const { auth, flow } = flowAt();
  await flow.requestCode({ phone: '+66812345678' }, 'en');
  auth.refuse('invalid_credentials');

  await flow.submitCode('000000');

  expect(flow.getState()).toMatchObject({ status: 'ready', error: { kind: 'wrong_code' } });
  expect(flow.getState()).toHaveProperty('sent');
});

test('a code may end in a Pending Sign-in, as a password does', async () => {
  const { auth, flow } = flowAt();
  const pending = {
    pending_sign_in_token: 'psi_1',
    expires_at: 'later',
    requires: 'second_factor' as const,
    missing_identifier_kinds: [],
  };
  await flow.requestCode(email, 'en');
  auth.result({ status: 'pending', pending: pending as never });

  await flow.submitCode('123456');

  expect(flow.getState()).toEqual({ status: 'pending', pending });
});

test('the two values of a link are sent as a challenge and its code', async () => {
  const { auth, flow } = flowAt();

  await flow.submitLink(link);

  expect(auth.asked).toEqual([{ challenge_id: 'chl_1', code: '123456' }]);
  expect(flow.getState()).toEqual({ status: 'signed_in' });
});

test.each([
  ['invalid_credentials', { kind: 'broken_link' }],
  ['rate_limited', { kind: 'wait', seconds: 30 }],
])('a link refused with %s', async (code, error) => {
  const { auth, flow } = flowAt();
  auth.refuse(code);

  await flow.submitLink(link);

  expect(flow.getState()).toEqual({ status: 'ready', error });
});

test('leaving a screen forgets its code and its error', async () => {
  const { auth, flow } = flowAt();
  await flow.requestCode(email, 'en');
  auth.refuse('invalid_credentials');
  await flow.submitCode('000000');

  flow.reset();

  expect(flow.getState()).toEqual({ status: 'ready' });
});

test('one request at a time', async () => {
  const { auth, flow } = flowAt();

  await Promise.all([flow.requestCode(email, 'en'), flow.requestCode(email, 'en')]);

  expect(auth.asked).toHaveLength(1);
});

test('without a code asked for, none is sent back', async () => {
  const { auth, flow } = flowAt();

  await flow.submitCode('123456');

  expect(auth.asked).toEqual([]);
});
