import { describe, expect, it } from 'vitest';
import type { BrowserFlow, BrowserFlowError } from './browser-flow.js';
import {
  codeFlowError,
  flowCodeMessages,
  flowWayOf,
  flowWays,
  isPersonsError,
} from './flow-codes.js';
import { messages } from './messages.js';

const flow = (
  rest: Partial<BrowserFlow> = {},
  ways = ['password', 'email_code', 'phone_code'],
): BrowserFlow => ({
  kind: 'sign_in',
  step: 'credentials',
  methods: ways.map((method) => ({ method: method as 'password', fields: [] })),
  action: 'https://auth.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  expires_at: '2026-01-01T00:00:00Z',
  language: 'en',
  ...rest,
});
const email = { email: 'ada@example.com' };
const phone = { phone: '+66812345678' };

describe('the form that a flow is drawn with', () => {
  it('is the first way offered, for a flow that nothing was sent to', () => {
    expect(flowWayOf(flow(), undefined).way).toBe('password');
    expect(flowWayOf(flow({}, ['phone_code']), undefined).way).toBe('phone_code');
    expect(flowWayOf(flow({}, ['provider']), undefined).way).toBeUndefined();
  });

  it.each<[string, Partial<BrowserFlow>, string]>([
    ['a wrong password', { values: email, error: { code: 'invalid_credentials' } }, 'password'],
    ['a wait with an address', { values: email, error: { code: 'rate_limited' } }, 'password'],
    ['a wait with a number', { values: phone, error: { code: 'rate_limited' } }, 'phone_code'],
    ['a refused number', { error: { code: 'invalid_phone', field: 'phone' } }, 'phone_code'],
    ['the cap on SMS', { error: { code: 'sms_limit_reached' } }, 'phone_code'],
    [
      'no mail sender',
      { values: email, error: { code: 'smtp_sender_not_configured' } },
      'email_code',
    ],
    [
      'no SMS sender',
      { values: phone, error: { code: 'http_sender_not_configured' } },
      'phone_code',
    ],
    ['another address', { values: email }, 'email_code'],
    ['another number', { values: phone }, 'phone_code'],
    ['the hint of a login request', { values: email, client: { client_name: 'Shop' } }, 'password'],
    ['a password that was set', { values: email, notice: 'password_changed' }, 'password'],
  ])('is that of %s', (_, rest, way) => {
    expect(flowWayOf(flow(rest), undefined)).toEqual({ way, error: rest.error });
  });

  it('is the one the person chose since, with nothing said of what was tried before', () => {
    const tried = flow({ values: email, error: { code: 'invalid_credentials' } });
    expect(flowWayOf(tried, 'email_code')).toEqual({ way: 'email_code', error: undefined });
    expect(flowWayOf(tried, 'provider').way).toBe('password');
    expect(flowWayOf(tried, ['email_code']).way).toBe('password');
  });

  it('keeps what was wrong where the way that was tried is offered no more', () => {
    const error = { code: 'code_sign_in_disabled' };
    expect(flowWayOf(flow({ error }, ['password']), undefined)).toEqual({
      way: 'password',
      error,
    });
  });

  it('leaves out a code that Turnstile guards', () => {
    const fields = [{ name: 'cf-turnstile-response', required: true }];
    const guarded = flow({
      methods: [
        { method: 'password', fields },
        { method: 'email_code', fields },
        { method: 'phone_code', fields: [] },
      ],
    });
    expect(flowWays(guarded)).toEqual(['password', 'phone_code']);
  });
});

describe('what was wrong', () => {
  const said = (code: string, step: BrowserFlow['step'], rest: Partial<BrowserFlowError> = {}) =>
    codeFlowError({ code, ...rest }, step, 'en');

  it('speaks of the code at the step of a code, and of the link at that of a link', () => {
    for (const code of ['invalid_credentials', 'invalid_code']) {
      expect(said(code, 'code')).toEqual({ field: 'code', message: messages.en.wrongCode });
      expect(said(code, 'link')).toEqual({ message: messages.en.brokenLink });
    }
    expect(said('invalid_credentials', 'credentials').message).toBe(messages.en.wrongCredentials);
  });

  it('stands under the field it is about', () => {
    expect(said('invalid_phone', 'credentials').field).toBe('phone');
    expect(said('phone_not_allowed', 'credentials').field).toBe('phone');
    expect(said('invalid_email', 'credentials').field).toBe('email');
  });

  it('says how long an SMS or a try has to wait', () => {
    expect(said('sms_limit_reached', 'credentials', { retry_after_seconds: 90 }).message).toBe(
      messages.en.smsLimit(90),
    );
    expect(said('rate_limited', 'code', { retry_after_seconds: 42 }).message).toBe(
      flowCodeMessages.en.wait(42),
    );
    expect(said('rate_limited', 'credentials', { retry_after_seconds: 42 }).message).toBe(
      messages.en.wait(42),
    );
  });

  it('tells the person nothing of the set-up of the Tenant, which is for the log', () => {
    for (const code of [
      'code_sign_in_disabled',
      'identifier_kind_not_enabled',
      'smtp_sender_not_configured',
      'http_sender_not_configured',
      'captcha_required',
    ]) {
      expect(said(code, 'credentials')).toEqual({ message: messages.en.notAvailable });
      expect(isPersonsError({ code })).toBe(false);
    }
    expect(isPersonsError({ code: 'invalid_phone' })).toBe(true);
  });
});
