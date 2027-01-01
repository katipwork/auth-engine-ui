import { describe, expect, it } from 'vitest';
import type { BrowserFlow, BrowserFlowError } from './browser-flow.js';
import { codeFlowError, isPersonsError } from './flow-codes.js';
import { flowSecondStepMessages, secondStepFlowError } from './flow-second-step.js';
import { messages, type Language } from './messages.js';
import { secondStepMessages } from './second-step-messages.js';

const flow = (
  step: BrowserFlow['step'],
  error?: BrowserFlowError,
  language: Language = 'en',
  methods: BrowserFlow['methods'] = [],
): BrowserFlow => ({
  kind: 'sign_in',
  step,
  methods,
  action: 'http://localhost/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'c',
  values: {},
  expires_at: '2030-01-01T00:00:00Z',
  language,
  ...(error ? { error } : {}),
});

describe.each(['en', 'th'] as const)('what was wrong at the second step (%s)', (language) => {
  const words = messages[language];
  const own = secondStepMessages[language];
  const here = flowSecondStepMessages[language];
  const said = (step: BrowserFlow['step'], error: BrowserFlowError, address?: 'email' | 'phone') =>
    secondStepFlowError(flow(step, error, language), address);

  it('says of a refused code nothing that belongs to one of the two forms', () => {
    expect(said('second_factor', { code: 'invalid_credentials' })).toEqual({
      message: here.refused,
    });
  });

  it('says a wrong code under its field', () => {
    const error = { code: 'invalid_code', field: 'code' };
    expect(said('enrolment', error)).toEqual({ field: 'code', message: own.wrongCode });
    expect(said('identifier_code', error)).toEqual({ field: 'code', message: words.wrongCode });
  });

  it('says what is wrong with an address under its field', () => {
    for (const [code, field, message] of [
      ['invalid_email', 'email', words.enterEmail],
      ['invalid_phone', 'phone', words.invalidPhone],
      ['phone_not_allowed', 'phone', words.phoneNotAllowed],
    ] as const) {
      expect(said('identifier', { code, field })).toEqual({ field, message });
    }
  });

  it('says an address that the account has already under the field that was sent', () => {
    expect(said('identifier', { code: 'identifier_held' }, 'email')).toEqual({
      field: 'email',
      message: own.emailHeld,
    });
    expect(said('identifier', { code: 'identifier_held' }, 'phone')).toEqual({
      field: 'phone',
      message: own.phoneHeld,
    });
  });

  it('says the waits', () => {
    expect(said('second_factor', { code: 'rate_limited', retry_after_seconds: 30 })).toEqual({
      message: words.wait(30),
    });
    const early = said('identifier_code', { code: 'rate_limited', retry_after_seconds: 60 });
    expect(early?.message).not.toBe(words.wait(60));
    expect(said('identifier', { code: 'sms_limit_reached' })).toEqual({
      message: words.smsLimit(undefined),
    });
  });

  it('has words for the rest', () => {
    expect(said('identifier', { code: 'too_many_identifiers' })).toEqual({
      message: here.tooManyIdentifiers,
    });
    expect(said('enrolment', { code: 'no_enrolment' })).toEqual({ message: here.enrolmentGone });
    expect(said('enrolment', { code: 'second_factor_disabled' })).toEqual({
      message: words.notAvailable,
    });
  });

  it('says that signing in is not available where the Second Factor was turned off', () => {
    expect(codeFlowError({ code: 'second_factor_disabled' }, 'credentials', language)).toEqual({
      message: words.notAvailable,
    });
  });

  it('says that the person signs in again, at the first step', () => {
    expect(codeFlowError({ code: 'sign_in_over' }, 'credentials', language)).toEqual({
      message: own.ended,
    });
  });

  it.each([{ code: 'invalid_request', field: 'method' }, { code: 'second_factor_disabled' }])(
    'says at the choice that a way which was pressed is no longer offered ($code)',
    (error) => {
      expect(said('recovery_choice', error)).toEqual({ message: own.choiceUnavailable });
    },
  );

  it('says that the app cannot be replaced, where the person can still keep it', () => {
    const chosen = flow('enrolment', { code: 'second_factor_disabled' }, language, [
      { method: 'keep_second_factor', fields: [] },
    ]);
    expect(secondStepFlowError(chosen)).toEqual({ message: own.replaceUnavailable });
  });

  it('says nothing of the form of an earlier step that was posted again', () => {
    expect(said('identifier_code', { code: 'invalid_request', field: 'method' })).toBeUndefined();
    expect(secondStepFlowError(flow('identifier'))).toBeUndefined();
  });
});

it('writes to the log nothing that a person brings about', () => {
  for (const code of ['sign_in_over', 'identifier_held', 'too_many_identifiers', 'no_enrolment']) {
    expect(isPersonsError({ code })).toBe(true);
  }
  expect(isPersonsError({ code: 'second_factor_disabled' })).toBe(false);
});
