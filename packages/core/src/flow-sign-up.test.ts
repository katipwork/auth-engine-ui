import { describe, expect, it } from 'vitest';
import { beginSignUpUrl, browserFlowMessages, type BrowserFlow } from './browser-flow.js';
import { signUpErrorOf, signUpFlowError, signUpWayOf } from './flow-sign-up.js';
import { messages } from './messages.js';
import { signUpMessages } from './sign-up-messages.js';
import { traitMessages } from './trait-messages.js';

type Method = BrowserFlow['methods'][number];
const method = (name: Method['method'], ...fields: string[]) => ({
  method: name,
  fields: fields.map((field) => ({ name: field, required: true })),
});

const flow = (more: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'sign_up',
  step: 'sign_up',
  methods: [
    method('password', 'email', 'password'),
    method('email_code', 'email'),
    method('phone_code', 'phone'),
  ],
  action: 'https://app.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  language: 'en',
  expires_at: '2026-12-26T00:00:00Z',
  ...more,
});

it('begins a sign-up as a sign-in is begun', () => {
  expect(beginSignUpUrl({ tenantId: 'tnt_a', language: 'th' })).toBe(
    '/v1/tenants/tnt_a/browser/sign-up?language=th',
  );
});

describe('the way of the first step', () => {
  it('is the password first, and another where the person chose it', () => {
    expect(signUpWayOf(flow(), undefined).way).toBe('password');
    expect(signUpWayOf(flow(), 'email_code').way).toBe('email_code');
    expect(signUpWayOf(flow(), 'other').way).toBe('password');
  });

  // As after `start_over`, or after a refusal: the flow does not say which way it was.
  it('is the password where only an address is given back', () => {
    const values = { email: 'ada@example.com' };
    expect(signUpWayOf(flow({ values }), undefined).way).toBe('password');
    const error = { code: 'invalid_email', field: 'email' };
    expect(signUpWayOf(flow({ values, error }), undefined)).toEqual({ way: 'password', error });
  });

  it('is the phone where the answer is about a number', () => {
    expect(signUpWayOf(flow({ values: { phone: '12' } }), undefined).way).toBe('phone_code');
    const error = { code: 'sms_limit_reached' };
    expect(signUpWayOf(flow({ error }), undefined).way).toBe('phone_code');
  });

  it('drops what was wrong once another way is chosen', () => {
    const error = { code: 'password_too_short', field: 'password' };
    expect(signUpWayOf(flow({ error }), 'phone_code').error).toBeUndefined();
  });

  // As where the Tenant turned it off while the page was open.
  it('keeps what was wrong with a way that is offered no more', () => {
    const error = { code: 'invalid_request', field: 'method' };
    expect(signUpWayOf(flow({ error }), undefined).error).toEqual(error);
    expect(signUpFlowError(flow({ error }), 8)).toEqual({ message: browserFlowMessages.en.failed });
  });

  it.each(['code', 'link', 'closed'] as const)(
    'says nothing at %s of the form of an earlier step',
    (step) => {
      const error = { code: 'invalid_request', field: 'method' };
      expect(signUpErrorOf(flow({ step, error }))).toBeUndefined();
    },
  );

  it('is none where every way is guarded and the widget cannot be shown', () => {
    const methods: BrowserFlow['methods'] = [];
    expect(signUpWayOf(flow({ methods }), undefined).way).toBeUndefined();
  });
});

describe('what was wrong', () => {
  const said = (code: string, field?: string, more: Partial<BrowserFlow> = {}) =>
    signUpFlowError(flow({ error: { code, ...(field ? { field } : {}) }, ...more }), 10);
  const own = signUpMessages.en;
  const words = messages.en;

  it.each([
    ['password_too_short', words.passwordTooShort(10)],
    ['password_too_long', words.passwordTooLong],
    ['password_breached', words.passwordBreached],
    ['password_required', words.passwordTooShort(10)],
  ])('is said of %s under the password', (code, message) => {
    expect(said(code, 'password')).toEqual({ field: 'password', message });
  });

  it('of an address that has an account is said under the field that was typed in', () => {
    expect(said('identifier_taken', 'email')).toEqual({ field: 'email', message: own.emailTaken });
    expect(said('identifier_taken', 'phone')).toEqual({ field: 'phone', message: own.phoneTaken });
  });

  it('of an address or a number is in the words of signing in', () => {
    expect(said('invalid_email', 'email')).toEqual({ field: 'email', message: words.enterEmail });
    expect(said('invalid_phone', 'phone')).toEqual({ field: 'phone', message: words.invalidPhone });
    expect(said('phone_not_allowed', 'phone')?.message).toBe(words.phoneNotAllowed);
    expect(said('sms_limit_reached')).toEqual({ message: words.smsLimit(undefined) });
  });

  it.each([
    'invalid_traits',
    'trait_not_user_managed',
    'traits_too_large',
    'traits_schema_not_set',
    'smtp_sender_not_configured',
    'http_sender_not_configured',
    'captcha_secret_rejected',
    'identifier_kind_not_enabled',
    'code_sign_in_disabled',
  ])('of %s is that signing up is not available', (code) => {
    expect(said(code)).toEqual({ message: own.notAvailable });
  });

  it('of the Traits, where the form has fields for them, is that they were not accepted', () => {
    const fields = [{ name: 'traits.a', required: false, trait: { type: 'string' as const } }];
    const methods: BrowserFlow['methods'] = [{ method: 'password', fields }];
    for (const code of ['invalid_traits', 'traits_too_large']) {
      expect(said(code, undefined, { methods })).toEqual({ message: traitMessages.en.refused });
    }
    expect(said('traits_schema_not_set', undefined, { methods })).toEqual({
      message: own.notAvailable,
    });
  });

  it('of a closed sign-up says so', () => {
    expect(said('registration_closed')).toEqual({ message: own.closedHeading });
  });

  it('is in the language of the flow', () => {
    expect(said('identifier_taken', 'email', { language: 'th' })?.message).toBe(
      signUpMessages.th.emailTaken,
    );
  });
});
