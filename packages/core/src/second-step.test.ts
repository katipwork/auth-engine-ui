import { expect, test, vi } from 'vitest';
import {
  AuthEngineError,
  createClient,
  type Client,
  type Fetch,
  type PendingSignIn,
} from './client.js';
import { createSecondStepFlow } from './second-step.js';

const pendingFor = (requires: string): PendingSignIn => ({
  pending_sign_in_token: 'psi_1',
  // Long past by any clock: the flow must not read it.
  expires_at: '2000-01-01T00:00:00Z',
  requires: requires as PendingSignIn['requires'],
});

const enrolment = { secret: 'ABCD', otpauthUrl: 'otpauth://totp/x?secret=ABCD' };
const refuse = (code: string, retryAfter?: number) => async () => {
  throw new AuthEngineError(code, 400, retryAfter);
};

const setup = (requires: string, client: Partial<Record<keyof Client, unknown>>) => {
  const clock = { now: 0 };
  const pending = pendingFor(requires);
  const flow = createSecondStepFlow(client as unknown as Client, pending, 'th', () => clock.now);
  return { flow, clock, pending };
};

const signedIn = async () => ({ status: 'signed_in' });
const identifier = () => ({
  status: 'pending',
  pending: { ...pendingFor('identifier'), missing_identifier_kinds: ['phone'] },
});

test('each requires has its step, and one that is not known is unsupported', () => {
  expect(setup('second_factor', {}).flow.getState()).toEqual({
    step: 'second_factor',
    method: 'app',
    busy: false,
  });
  expect(setup('enrolment', {}).flow.getState()).toEqual({ step: 'enrolment', busy: false });
  for (const requires of ['identifier', 'something_new']) {
    const { flow, pending } = setup(requires, {});
    expect(flow.getState()).toEqual({ step: 'unsupported' });
    expect(pending.pending_sign_in_token).toBe('');
  }
});

test('a right code signs in, with the code or a Recovery Code, and the token is let go', async () => {
  const signIn = vi.fn(signedIn);
  const app = setup('second_factor', { signIn });
  await app.flow.submitCode('123456');
  expect(signIn).toHaveBeenLastCalledWith({ pending_sign_in_token: 'psi_1', totp_code: '123456' });
  expect(app.flow.getState()).toEqual({ step: 'signed_in' });
  expect(app.pending.pending_sign_in_token).toBe('');

  const recovery = setup('second_factor', { signIn });
  recovery.flow.useMethod('recovery');
  await recovery.flow.submitCode('ABCDE-FGHJK');
  expect(signIn).toHaveBeenLastCalledWith({
    pending_sign_in_token: 'psi_1',
    recovery_code: 'ABCDE-FGHJK',
  });
});

test('a refused code is only "not accepted", until the fifth ends the Pending Sign-in', async () => {
  const signIn = vi.fn(refuse('invalid_credentials'));
  const { flow, pending } = setup('second_factor', { signIn });

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    // Both ways of giving a code are counted together.
    if (attempt === 3) flow.useMethod('recovery');
    await flow.submitCode('000000');
    expect(flow.getState()).toMatchObject({
      step: 'second_factor',
      error: { kind: 'code_refused' },
    });
  }
  await flow.submitCode('000000');

  expect(flow.getState()).toEqual({ step: 'ended' });
  expect(pending.pending_sign_in_token).toBe('');
});

test('a wait is not a wrong code', async () => {
  const signIn = vi.fn(refuse('rate_limited', 30));
  const { flow } = setup('second_factor', { signIn });
  for (let attempt = 1; attempt <= 8; attempt += 1) await flow.submitCode('000000');
  expect(flow.getState()).toMatchObject({ error: { kind: 'wait', seconds: 30 } });
});

test('ten minutes after the page was given it, it has ended, and nothing is sent', async () => {
  const signIn = vi.fn(refuse('invalid_credentials'));
  const { flow, clock } = setup('second_factor', { signIn });
  clock.now = 599_999;
  await flow.submitCode('000000');
  expect(flow.getState()).toMatchObject({ step: 'second_factor' });

  clock.now = 600_000;
  await flow.submitCode('000000');
  expect(flow.getState()).toEqual({ step: 'ended' });
  expect(signIn).toHaveBeenCalledTimes(1);
});

test('one submission at a time', async () => {
  const signIn = vi.fn(() => new Promise(() => {}));
  const { flow } = setup('second_factor', { signIn });
  void flow.submitCode('000000');
  void flow.submitCode('000000');
  flow.useMethod('recovery');
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(flow.getState()).toEqual({ step: 'second_factor', method: 'app', busy: true });
});

test('an Enrolment is started once, however often it is asked', async () => {
  const startEnrolment = vi.fn(async () => enrolment);
  const { flow } = setup('enrolment', { startEnrolment });

  await Promise.all([flow.start(), flow.start()]);
  await flow.start();

  expect(startEnrolment).toHaveBeenCalledTimes(1);
  expect(flow.getState()).toEqual({ step: 'enrolment', busy: false, enrolment });
});

test('a right first code gives the Recovery Codes, and only "Continue" goes on', async () => {
  const confirmEnrolment = vi.fn(async () => ({
    recoveryCodes: ['A', 'B'],
    next: { status: 'signed_in' },
  }));
  const { flow, pending } = setup('enrolment', {
    startEnrolment: async () => enrolment,
    confirmEnrolment,
  });
  await flow.start();
  await flow.submitCode('123456');

  expect(confirmEnrolment).toHaveBeenCalledWith({
    pending_sign_in_token: 'psi_1',
    totp_code: '123456',
    language: 'th',
  });
  // The secret is gone with the step, and so is the token.
  expect(flow.getState()).toEqual({ step: 'recovery_codes', codes: ['A', 'B'] });
  expect(pending.pending_sign_in_token).toBe('');

  flow.proceed();
  expect(flow.getState()).toEqual({ step: 'signed_in' });
});

test('an Enrolment followed by a missing Identifier shows the Recovery Codes first', async () => {
  const next = identifier();
  const { flow } = setup('enrolment', {
    startEnrolment: async () => enrolment,
    confirmEnrolment: async () => ({ recoveryCodes: ['A'], next }),
  });
  await flow.start();
  await flow.submitCode('123456');
  expect(flow.getState()).toMatchObject({ step: 'recovery_codes' });

  flow.proceed();
  expect(flow.getState()).toEqual({ step: 'unsupported' });
  expect(next.pending.pending_sign_in_token).toBe('');
});

test('a second step that leaves an Identifier missing goes on to it', async () => {
  const { flow } = setup('second_factor', { signIn: async () => identifier() });
  await flow.submitCode('123456');
  expect(flow.getState()).toEqual({ step: 'unsupported' });
});

test('a wrong first code keeps the QR code, and an Enrolment that ran out offers a new one', async () => {
  const startEnrolment = vi.fn(async () => enrolment);
  const answers = [refuse('invalid_code'), refuse('no_enrolment')];
  const { flow } = setup('enrolment', {
    startEnrolment,
    confirmEnrolment: () => answers.shift()!(),
  });
  await flow.start();

  await flow.submitCode('000000');
  expect(flow.getState()).toMatchObject({ enrolment, error: { kind: 'wrong_code' } });

  await flow.submitCode('000000');
  expect(flow.getState()).toEqual({
    step: 'enrolment',
    busy: false,
    error: { kind: 'enrolment_expired' },
  });

  await flow.restartEnrolment();
  expect(startEnrolment).toHaveBeenCalledTimes(2);
  expect(flow.getState()).toEqual({ step: 'enrolment', busy: false, enrolment });
});

test.each(['invalid_credentials', 'second_factor_disabled', 'second_factor_exists'])(
  'an Enrolment refused with %s has ended for certain',
  async (code) => {
    const starting = setup('enrolment', { startEnrolment: refuse(code) });
    await starting.flow.start();
    expect(starting.flow.getState()).toEqual({ step: 'ended' });

    const confirming = setup('enrolment', {
      startEnrolment: async () => enrolment,
      confirmEnrolment: refuse(code),
    });
    await confirming.flow.start();
    await confirming.flow.submitCode('123456');
    expect(confirming.flow.getState()).toEqual({ step: 'ended' });
  },
);

test('a start that failed can be tried again', async () => {
  const answers = [refuse('unreachable'), async () => enrolment];
  const { flow } = setup('enrolment', { startEnrolment: () => answers.shift()!() });
  await flow.start();
  expect(flow.getState()).toEqual({
    step: 'enrolment',
    busy: false,
    error: { kind: 'unreachable' },
  });

  await flow.restartEnrolment();
  expect(flow.getState()).toMatchObject({ enrolment });
});

const http = (status: number, body: object) => {
  const sent: [string, unknown][] = [];
  const fetch: Fetch = async (url, init) => {
    sent.push([url, JSON.parse(init.body!)]);
    return { status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
  };
  return { client: createClient({ baseUrl: '/v1', headers: {}, fetch }), sent };
};

test('the client starts an Enrolment with the token in the body', async () => {
  const { client, sent } = http(201, {
    secret: 'ABCD',
    otpauth_url: enrolment.otpauthUrl,
    expires_at: 'x',
  });
  expect(await client.startEnrolment('psi_1')).toEqual(enrolment);
  expect(sent).toEqual([['/v1/user/second-factor', { pending_sign_in_token: 'psi_1' }]]);
});

test('the client tells a Session from a Pending Sign-in in a confirmation by its token', async () => {
  const body = { pending_sign_in_token: 'psi_1', totp_code: '123456' };

  const done = http(201, { user_id: 'usr_1', recovery_codes: ['A'] });
  expect(await done.client.confirmEnrolment(body)).toEqual({
    recoveryCodes: ['A'],
    next: { status: 'signed_in' },
  });
  expect(done.sent).toEqual([['/v1/user/second-factor/confirmation', body]]);

  const rest = {
    pending_sign_in_token: 'psi_1',
    expires_at: 'x',
    requires: 'identifier',
    missing_identifier_kinds: ['phone'],
  };
  const more = http(201, { ...rest, recovery_codes: ['A'] });
  expect(await more.client.confirmEnrolment(body)).toEqual({
    recoveryCodes: ['A'],
    next: { status: 'pending', pending: rest },
  });

  await expect(http(201, { user_id: 'usr_1' }).client.confirmEnrolment(body)).rejects.toThrow(
    /unexpected_response/,
  );
});
