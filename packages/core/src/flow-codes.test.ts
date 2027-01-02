import { describe, expect, it } from 'vitest';
import type { BrowserFlow, BrowserFlowError } from './browser-flow.js';
import { codeFlowError, flowCodeMessages, flowWayOf, isPersonsError } from './flow-codes.js';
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
    ['a wrong password', { tried: 'password', error: { code: 'invalid_credentials' } }, 'password'],
    [
      'a wait at a code by email',
      { tried: 'email_code', error: { code: 'rate_limited' } },
      'email_code',
    ],
    [
      'a wait at a code by SMS',
      { tried: 'phone_code', error: { code: 'rate_limited' } },
      'phone_code',
    ],
    // What else the flow says tells nothing of the way.
    [
      'a code that was left',
      { tried: 'email_code', values: email, client: { client_name: 'Shop' } },
      'email_code',
    ],
    ['an address with no way tried', { values: email }, 'password'],
    ['a number with no way tried', { values: phone, error: { code: 'rate_limited' } }, 'password'],
    ['a provider, which has no form', { tried: 'provider', values: email }, 'password'],
  ])('is that of %s', (_, rest, way) => {
    expect(flowWayOf(flow(rest), undefined)).toEqual({ way, error: rest.error });
  });

  it('is the one the person chose since, with nothing said of what was tried before', () => {
    const tried = flow({ tried: 'password', error: { code: 'invalid_credentials' } });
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
});

describe('what was wrong', () => {
  const said = (code: string, step: BrowserFlow['step'], rest: Partial<BrowserFlowError> = {}) =>
    codeFlowError({ code, ...rest }, step, 'en');

  it('speaks of the code at the step of a code, and of the link at that of a link', () => {
    for (const code of ['invalid_credentials', 'invalid_code']) {
      expect(said(code, 'code')).toEqual({ field: 'code', message: messages.en.wrongCode });
      expect(said(code, 'link')).toEqual({ message: flowCodeMessages.en.brokenLink });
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
      'captcha_secret_rejected',
    ]) {
      expect(said(code, 'credentials')).toEqual({ message: messages.en.notAvailable });
      expect(isPersonsError({ code })).toBe(false);
    }
    expect(isPersonsError({ code: 'invalid_phone' })).toBe(true);
  });
});
