import { describe, expect, test } from 'vitest';
import { createClient, type Fetch } from './client.js';
import { createSignUpFlow, signUpWays } from './sign-up.js';
import type { SignInOptions } from './client.js';

interface Call {
  url: string;
  body: Record<string, unknown>;
}

const setup = () => {
  const calls: Call[] = [];
  const answers: [number, unknown?, (number | undefined)?][] = [];
  const fetch: Fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body!) as Record<string, unknown> });
    const [status, body, retryAfter] = answers.shift()!;
    return {
      status,
      headers: { get: () => (retryAfter === undefined ? null : `${retryAfter}`) },
      text: async () => (body === undefined ? '' : JSON.stringify(body)),
    };
  };
  let time = 1000;
  const flow = createSignUpFlow(
    createClient({ baseUrl: '/v1', headers: {}, fetch }),
    undefined,
    () => time,
  );
  const answer = (status: number, body?: unknown, retryAfter?: number) => {
    answers.push([status, body, retryAfter]);
  };
  const refuse = (status: number, code: string, retryAfter?: number) =>
    answer(status, { error: { code } }, retryAfter);
  return { flow, calls, answer, refuse, later: (ms: number) => (time += ms) };
};

const registered = { challenge_id: 'chl_1', expires_at: '2030-01-01T00:00:00Z' };
const email = { email: 'ada@example.com' };
const phone = { phone: '+66812345678' };

describe('registering', () => {
  test('with a password, sends both and waits for the code', async () => {
    const { flow, calls, answer } = setup();
    answer(202, registered);

    await flow.register(email, 'correct horse', 'th');

    expect(calls).toEqual([
      { url: '/v1/users', body: { ...email, password: 'correct horse', language: 'th' } },
    ]);
    expect(flow.getState()).toEqual({ status: 'ready', sent: { to: email, again: 61_000 } });
  });

  test('without a password, sends no field for one', async () => {
    const { flow, calls, answer } = setup();
    answer(202, registered);

    await flow.register(phone, undefined, 'en');

    expect(calls[0]!.body).toEqual({ ...phone, language: 'en' });
  });

  test.each([
    'identifier_taken',
    'invalid_email',
    'invalid_phone',
    'phone_not_allowed',
    'password_too_short',
    'password_too_long',
    'password_breached',
  ])('a refusal with %s is told as such, and no code is waited for', async (code) => {
    const { flow, refuse } = setup();
    refuse(code === 'identifier_taken' ? 409 : 400, code);

    await flow.register(email, 'correct horse', 'en');

    expect(flow.getState()).toEqual({ status: 'ready', error: { kind: code } });
  });

  test.each(['invalid_traits', 'trait_not_user_managed', 'captcha_required', 'password_required'])(
    'what a person cannot mend, such as %s, is told in general words',
    async (code) => {
      const { flow, refuse } = setup();
      refuse(400, code);

      await flow.register(email, 'correct horse', 'en');

      expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'not_available' } });
    },
  );

  test('a limit gives the time to wait', async () => {
    const { flow, refuse } = setup();
    refuse(429, 'rate_limited', 600);

    await flow.register(email, 'correct horse', 'en');

    expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'wait', seconds: 600 } });
  });

  test('where sign-up has been closed meanwhile, the flow is closed', async () => {
    const { flow, refuse } = setup();
    refuse(403, 'registration_closed');

    await flow.register(email, 'correct horse', 'en');

    expect(flow.getState()).toEqual({ status: 'closed' });
  });

  test('only one request is on its way', async () => {
    const { flow, calls, answer } = setup();
    answer(202, registered);

    await Promise.all([flow.register(email, 'a', 'en'), flow.register(email, 'a', 'en')]);

    expect(calls).toHaveLength(1);
  });
});

describe('the code', () => {
  const toCode = async (to: typeof email | typeof phone = email) => {
    const all = setup();
    all.answer(202, registered);
    await all.flow.register(to, undefined, 'en');
    return all;
  };

  test.each([
    [email, '/v1/email-verifications'],
    [phone, '/v1/phone-verifications'],
  ])('goes back with the challenge of the registration (%o)', async (to, url) => {
    const { flow, calls, answer } = await toCode(to);
    answer(200, { user_id: 'usr_1' });

    await flow.submitCode('123456');

    expect(calls[1]).toEqual({ url, body: { challenge_id: 'chl_1', code: '123456' } });
    expect(flow.getState()).toMatchObject({ status: 'signed_in' });
  });

  test('can end in a Pending Sign-in, which is no Session', async () => {
    const { flow, answer } = await toCode();
    const pending = {
      pending_sign_in_token: 'psi_1',
      expires_at: '2030-01-01T00:00:00Z',
      requires: 'enrolment',
    };
    answer(200, pending);

    await flow.submitCode('123456');

    expect(flow.getState()).toEqual({ status: 'pending', pending });
  });

  test('that is refused keeps its screen', async () => {
    const { flow, refuse } = await toCode();
    refuse(400, 'invalid_code');

    await flow.submitCode('000000');

    expect(flow.getState()).toMatchObject({
      status: 'ready',
      error: { kind: 'wrong_code' },
      sent: { to: email },
    });
  });

  test.each([
    [email, '/v1/email-verification-codes'],
    [phone, '/v1/phone-verification-codes'],
  ])(
    'is asked for again with the same challenge, in the language of the page (%o)',
    async (to, url) => {
      const { flow, calls, answer, later } = await toCode(to);
      later(60_000);
      answer(202);
      answer(200, { user_id: 'usr_1' });

      await flow.requestNewCode('th');
      expect(flow.getState()).toEqual({ status: 'ready', sent: { to, again: 121_000 } });
      await flow.submitCode('123456');

      expect(calls[1]).toEqual({ url, body: { challenge_id: 'chl_1', language: 'th' } });
      expect(calls[2]!.body['challenge_id']).toBe('chl_1');
    },
  );

  test('asked for too often, waits as long as auth-engine says', async () => {
    const { flow, refuse } = await toCode();
    refuse(429, 'rate_limited', 900);

    await flow.requestNewCode('en');

    expect(flow.getState()).toMatchObject({
      error: { kind: 'wait', seconds: 900 },
      sent: { again: 901_000 },
    });
  });

  test('refused for too many tries leaves the wait for another code as it was', async () => {
    const { flow, refuse } = await toCode();
    refuse(429, 'rate_limited', 900);

    await flow.submitCode('123456');

    expect(flow.getState()).toMatchObject({
      error: { kind: 'wait', seconds: 900 },
      sent: { again: 61_000 },
    });
  });

  test('is forgotten with its challenge when the screen is left', async () => {
    const { flow, calls } = await toCode();

    flow.reset();
    await flow.submitCode('123456');
    await flow.requestNewCode('en');

    expect(flow.getState()).toEqual({ status: 'ready' });
    expect(calls).toHaveLength(1);
  });
});

describe('the link', () => {
  const link = { challengeId: 'chl_link', code: '123456' };

  test('returns its own challenge', async () => {
    const { flow, calls, answer } = setup();
    answer(200, { user_id: 'usr_1' });

    await flow.verifyLink(link);

    expect(calls).toEqual([
      { url: '/v1/email-verifications', body: { challenge_id: 'chl_link', code: '123456' } },
    ]);
    expect(flow.getState()).toEqual({ status: 'signed_in' });
  });

  test('that does not work is broken, and one that could not be tried is not', async () => {
    const { flow, refuse } = setup();
    refuse(429, 'rate_limited', 30);
    await flow.verifyLink(link);
    expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'wait', seconds: 30 } });

    refuse(400, 'invalid_code');
    await flow.verifyLink(link);
    expect(flow.getState()).toEqual({ status: 'ready', error: { kind: 'broken_link' } });
  });
});

describe('what is offered', () => {
  const options = {
    sign_up: 'open',
    identifier_kinds: ['email', 'phone'],
    email_code_sign_in: 'enabled',
    min_password_length: 12,
  } as SignInOptions;

  test('follows the settings of the Tenant', () => {
    expect(signUpWays(options)).toEqual({
      open: true,
      email: true,
      passwordless: true,
      phone: true,
      minPasswordLength: 12,
    });
    expect(signUpWays({ ...options, email_code_sign_in: 'disabled' }).passwordless).toBe(false);
    expect(signUpWays({ ...options, identifier_kinds: ['phone'] })).toMatchObject({
      email: false,
      passwordless: false,
    });
    expect(signUpWays({ ...options, sign_up: 'closed' }).open).toBe(false);
  });
});
