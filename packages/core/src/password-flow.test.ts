import { describe, expect, it } from 'vitest';
import { beginPasswordResetUrl } from './browser-flow.js';
import { passwordFlowMessages, resetFlowErrorMessage } from './password-flow.js';

describe('the address that begins a reset', () => {
  it('is built as that of a sign-in is', () => {
    expect(beginPasswordResetUrl({ tenantId: 'tnt_a' })).toBe(
      '/v1/tenants/tnt_a/browser/password-reset',
    );
    expect(
      beginPasswordResetUrl({
        tenantId: 'tnt_a',
        browserUrl: 'http://localhost:8080/',
        returnTo: 'https://shop.example/cart',
        language: 'th',
      }),
    ).toBe(
      'http://localhost:8080/v1/tenants/tnt_a/browser/password-reset' +
        '?return_to=https%3A%2F%2Fshop.example%2Fcart&language=th',
    );
  });
});

describe('what was wrong at a step of a password', () => {
  const codes = [
    'identifier_not_found',
    'password_too_short',
    'password_too_long',
    'password_breached',
    'invalid_request',
    'rate_limited',
    'smtp_sender_not_configured',
    'http_sender_not_configured',
    'captcha_required',
    'captcha_failed',
    'captcha_secret_rejected',
    'captcha_unavailable',
  ];

  it.each(codes)('has words of its own for %s, in both languages', (code) => {
    const error = { code, ...(code === 'invalid_request' ? { field: 'email' } : {}) };
    const [en, th] = (['en', 'th'] as const).map((language) =>
      resetFlowErrorMessage(error, language, 12),
    );
    expect(en).not.toBe('That did not work. Try again');
    expect(th).not.toBe(en);
  });

  it('says the minimum that the flow asks for, and the wait that it tells', () => {
    expect(resetFlowErrorMessage({ code: 'password_too_short' }, 'en', 12)).toBe(
      'Use at least 12 characters',
    );
    expect(resetFlowErrorMessage({ code: 'rate_limited', retry_after_seconds: 90 }, 'en', 8)).toBe(
      'Too many tries. You can try again in 2 minutes',
    );
  });

  it('has something to say of what it does not know', () => {
    expect(resetFlowErrorMessage({ code: 'new_code' }, 'en', 8)).toBe(
      'That did not work. Try again',
    );
  });

  it('asks nothing of an invited person again', () => {
    expect(passwordFlowMessages.en.invitationOverLead).not.toMatch(/new|again|forgot/i);
  });
});
