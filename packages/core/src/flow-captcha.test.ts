import { describe, expect, it } from 'vitest';
import type { BrowserFlow } from './browser-flow.js';
import { captchaFlowError, flowCaptchaMessages, withoutGuarded } from './flow-captcha.js';
import { codeFlowError, flowWayOf, flowWays, isPersonsError } from './flow-codes.js';
import { recoveryFlowErrorMessage } from './password-flow.js';
import { signUpFlowError } from './flow-sign-up.js';

const guard = [{ name: 'cf-turnstile-response', required: true }];
const flow = (rest: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'sign_in',
  step: 'credentials',
  methods: [
    { method: 'password', fields: [] },
    { method: 'email_code', fields: guard },
    { method: 'phone_code', fields: guard },
  ],
  action: 'https://auth.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  expires_at: '2026-01-01T00:00:00Z',
  language: 'en',
  ...rest,
});

const own = ['captcha_required', 'captcha_failed', 'captcha_unavailable'] as const;

describe('a way that is guarded with Turnstile', () => {
  it('is a way like any other, which a page can draw with its widget', () => {
    expect(flowWays(flow())).toEqual(['password', 'email_code', 'phone_code']);
  });

  it('is taken out of the flow of a page that cannot show the widget', () => {
    expect(flowWays(withoutGuarded(flow()))).toEqual(['password']);
    expect(withoutGuarded(flow()).action).toBe(flow().action);
  });
});

describe('what was wrong with the check', () => {
  it.each(own)('has words of its own for %s, in both languages and at every step', (code) => {
    for (const language of ['en', 'th'] as const) {
      const words = captchaFlowError(code, language);
      expect(words).toBeDefined();
      expect(codeFlowError({ code }, 'credentials', language)).toEqual({ message: words });
      expect(codeFlowError({ code }, 'code', language)).toEqual({ message: words });
      expect(recoveryFlowErrorMessage({ code }, language, 8)).toBe(words);
      expect(signUpFlowError(flow({ step: 'sign_up', language, error: { code } }), 8)).toEqual({
        message: words,
      });
    }
    expect(captchaFlowError(code, 'th')).not.toBe(captchaFlowError(code, 'en'));
  });

  it('has none for a secret that Cloudflare rejected, which is of the set-up', () => {
    expect(captchaFlowError('captcha_secret_rejected', 'en')).toBeUndefined();
    expect(isPersonsError({ code: 'captcha_secret_rejected' })).toBe(false);
  });

  it('is said on the form of the way that is guarded, which the password at signing in is not', () => {
    const error = { code: 'captcha_failed' };
    const tried = flow({ error, values: { email: 'ada@example.com' } });
    expect(flowWayOf(tried, undefined)).toEqual({ way: 'email_code', error });
    expect(flowWayOf(flow({ error, values: { phone: '+66812345678' } }), undefined).way).toBe(
      'phone_code',
    );
  });

  it('is said of the password where that is what is guarded', () => {
    const methods = [{ method: 'password' as const, fields: guard }];
    const error = { code: 'captcha_failed' };
    expect(flowWayOf(flow({ methods, error }), undefined).way).toBe('password');
  });

  it('is not of the log where a person brings it about', () => {
    expect(isPersonsError({ code: 'captcha_failed' })).toBe(true);
    expect(isPersonsError({ code: 'captcha_required' })).toBe(true);
    expect(isPersonsError({ code: 'captcha_unavailable' })).toBe(false);
  });

  it('has words for the widget itself in both languages', () => {
    for (const key of Object.keys(flowCaptchaMessages.en)) {
      const k = key as keyof typeof flowCaptchaMessages.en;
      expect(flowCaptchaMessages.th[k]).not.toBe(flowCaptchaMessages.en[k]);
    }
  });
});
