import { describe, expect, it } from 'vitest';
import type { BrowserFlow } from './browser-flow.js';
import {
  accessOf,
  accountErrorOf,
  accountMessages,
  accountRowsOf,
  accountSections,
  accountViewOf,
  deviceOf,
  dateOf,
  lastUsedOf,
  sectionOfNotice,
  sectionOfWay,
} from './flow-account.js';
import { secondStepFlowError } from './flow-second-step.js';

type Way = BrowserFlow['methods'][number]['method'];

const way = (method: Way, ...fields: string[]) => ({
  method,
  fields: fields.map((name) => ({ name, required: false })),
});
const one = (
  id: string,
  kind: 'email' | 'phone',
  value: string,
  verified = true,
  primary = false,
) => ({ id, kind, value, verified, primary });

const flow = (rest: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'settings',
  step: 'settings',
  methods: [way('add_identifier', 'email', 'phone'), way('end_all_sessions')],
  action: 'https://auth.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  expires_at: '2026-01-01T00:00:00Z',
  language: 'en',
  identifiers: [
    one('idn_a', 'email', 'a@example.com', true, true),
    one('idn_b', 'phone', '+66812345678'),
    one('idn_c', 'email', 'c@example.com', false),
  ],
  ...rest,
});
const change = { kind: 'email', replaces: one('idn_a', 'email', 'a@example.com', true, true) };

describe('the two tables', () => {
  it.each<[Way, string]>([
    ['traits', 'details'],
    ['change_password', 'password'],
    ['set_password', 'password'],
    ['add_second_factor', 'second-factor'],
    ['new_recovery_codes', 'second-factor'],
    ['remove_second_factor', 'second-factor'],
    ['add_identifier', 'identifiers'],
    ['make_primary', 'identifiers'],
    ['remove_identifier', 'identifiers'],
    ['link_provider', 'providers'],
    ['remove_provider', 'providers'],
    ['end_session', 'devices'],
    ['end_all_sessions', 'devices'],
    ['revoke_consent', 'applications'],
  ])('has the way %s in the section %s', (tried, section) => {
    expect(sectionOfWay[tried]).toBe(section);
    expect(accountViewOf(flow({ tried }), {}).section).toBe(section);
  });

  it('has a section for every way of the step `settings` and for no other', () => {
    expect(Object.keys(sectionOfWay)).toHaveLength(14);
  });

  it.each(Object.entries(sectionOfNotice))('has the notice %s in the section %s', (notice, of) => {
    expect(accountViewOf(flow({ notice: notice as 'saved' }), {})).toEqual({
      section: of,
      notice,
    });
  });
});

describe('what is drawn', () => {
  const error = { code: 'rate_limited' };

  it('is the menu where nothing says otherwise', () => {
    expect(accountViewOf(flow(), {})).toEqual({});
    expect(accountViewOf(flow(), { section: 'menu' })).toEqual({});
    expect(accountViewOf(flow({ tried: 'totp' }), {})).toEqual({});
  });

  it('is what the address names, drawn as new', () => {
    const stale = flow({ tried: 'traits', error, notice: 'saved' });
    expect(accountViewOf(stale, { section: 'devices' })).toEqual({ section: 'devices' });
    expect(accountViewOf(stale, { section: 'details' })).toEqual({ section: 'details' });
    // "Back to your account", after a change that the flow still names.
    expect(accountViewOf(stale, { section: 'menu' })).toEqual({});
  });

  it('is what the flow says where the address is given twice or names nothing', () => {
    const done = flow({ notice: 'saved' });
    for (const section of [['devices', 'devices'], 'other', '']) {
      expect(accountViewOf(done, { section })).toEqual({ section: 'details', notice: 'saved' });
    }
  });

  it('has the form that the address names, where the flow can take it', () => {
    const of = (form: unknown, rest: Partial<BrowserFlow> = {}) =>
      accountViewOf(flow(rest), { section: 'identifiers', form }).form;
    expect(of('email')).toEqual({ kind: 'email' });
    expect(of('phone')).toEqual({ kind: 'phone' });
    expect(of('idn_a')).toEqual(change);
    // Not verified, unknown, twice.
    for (const form of ['idn_c', 'idn_x', ['email', 'phone'], undefined]) {
      expect(of(form)).toBeUndefined();
    }
    expect(of('phone', { methods: [way('add_identifier', 'email')] })).toBeUndefined();
    expect(of('idn_a', { methods: [] })).toBeUndefined();
    expect(accountViewOf(flow(), { section: 'devices', form: 'email' }).form).toBeUndefined();
  });

  it('comes back to the form of a refused add, with what was typed', () => {
    const tried = flow({ tried: 'add_identifier', error, values: { phone: '12' } });
    expect(accountViewOf(tried, {})).toEqual({
      section: 'identifiers',
      error,
      form: { kind: 'phone' },
      typed: '12',
    });
  });

  it('comes back to the form of the row of a refused change', () => {
    const values = { email: 'b@example.com', replaces: 'idn_a' };
    expect(accountViewOf(flow({ tried: 'add_identifier', error, values }), {})).toEqual({
      section: 'identifiers',
      error,
      form: change,
      typed: 'b@example.com',
    });
  });

  it('shows the list where what was refused has no form to come back to', () => {
    const of = (rest: Partial<BrowserFlow>) =>
      accountViewOf(flow({ tried: 'add_identifier', error, ...rest }), {});
    const list = { section: 'identifiers', error };
    // What `replaces` named is not theirs, and the way is gone.
    expect(of({ values: { email: 'b@example.com', replaces: 'idn_x' } })).toEqual(list);
    expect(of({ values: { email: 'b@example.com' }, methods: [] })).toEqual(list);
    // After `cancel` there is no error, and nothing typed.
    expect(accountViewOf(flow({ tried: 'add_identifier' }), {})).toEqual({
      section: 'identifiers',
    });
  });

  it('keeps the section of a way that is offered no more', () => {
    expect(accountViewOf(flow({ tried: 'revoke_consent', error }), {})).toEqual({
      section: 'applications',
      error,
    });
  });

  it('says an error with no way tried over the menu', () => {
    expect(accountViewOf(flow({ error }), {})).toEqual({ error });
  });
});

describe('the rows of the menu', () => {
  it('has only those with something to show or a way to take', () => {
    expect(accountRowsOf(flow({ methods: [], identifiers: [] }))).toEqual([]);
    expect(accountRowsOf(flow())).toEqual(['identifiers']);
  });

  it('has all seven for a person with everything', () => {
    const full = flow({
      methods: [way('traits', 'traits.a'), way('add_identifier', 'email')],
      password_set: false,
      second_factor: {
        enrolled: true,
        enrolled_at: '2026-01-01T00:00:00Z',
        recovery_codes_left: 8,
        policy: 'required',
      },
      external_identities: [
        {
          id: 'xid_a',
          provider: 'google',
          linked_at: '2026-01-01T00:00:00Z',
          last_signed_in_at: '2026-01-01T00:00:00Z',
        },
      ],
      sessions: [
        {
          id: 'ses_a',
          created_at: '2026-01-01T00:00:00Z',
          last_used_at: '2026-01-01T00:00:00Z',
          ip_address: '',
          user_agent: '',
          current: true,
        },
      ],
      consents: [
        {
          client: { client_id: 'oac_a', client_name: 'Forum' },
          scopes: ['openid'],
          remembered: true,
          granted_at: '2026-01-01T00:00:00Z',
          last_used_at: null,
        },
      ],
    });
    expect(accountRowsOf(full)).toEqual([...accountSections]);
  });
});

describe('a device', () => {
  it.each<[string, string]>([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
      'Chrome on Windows',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0',
      'Edge on Windows',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1',
      'Safari on iPhone',
    ],
    [
      'Mozilla/5.0 (iPad; CPU OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1',
      'Chrome on iPad',
    ],
    [
      'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
      'Chrome on Android',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', 'Firefox on Linux'],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15',
      'Safari on Mac',
    ],
  ])('is read from %s', (userAgent, name) => {
    expect(deviceOf(userAgent, 'en')).toBe(name);
  });

  it('is said in Thai', () => {
    expect(deviceOf('(Windows NT 10.0) Firefox/145.0', 'th')).toBe('Firefox บน Windows');
  });

  it('is the text itself where either cannot be read, and unknown where there is none', () => {
    for (const text of ['curl/8.12', 'MyApp/2.0 (Android 16)', 'Firefox/145.0']) {
      expect(deviceOf(text, 'en')).toBe(text);
    }
    expect(deviceOf('', 'en')).toBe('Unknown device');
    expect(deviceOf('', 'th')).toBe(accountMessages.th.unknownDevice);
  });
});

it('says when something was last used: how long ago within a day, and else the date', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const of = (when: string, language: 'en' | 'th' = 'en') => lastUsedOf(when, language, now);
  expect(of('2026-12-12T11:59:30Z')).toBe('Last used just now');
  expect(of('2026-12-12T11:59:30Z', 'th')).toBe('ใช้ล่าสุดเมื่อสักครู่');
  expect(of('2026-12-12T11:55:00Z')).toBe('Last used 5 minutes ago');
  expect(of('2026-12-12T09:00:00Z')).toBe('Last used 3 hours ago');
  expect(of('2026-11-02T12:00:00Z')).toBe('Last used Nov 2, 2026');
  expect(of('2026-11-02T12:00:00Z', 'th')).toBe('ใช้ล่าสุด 2 พ.ย. 2569');
});

it('writes the day that it was in the time zone that is asked for', () => {
  // Half past midnight on the 3rd in Bangkok.
  const when = '2026-11-02T17:30:00Z';
  expect(dateOf(when, 'en', 'UTC')).toBe('Nov 2, 2026');
  expect(dateOf(when, 'en', 'Asia/Bangkok')).toBe('Nov 3, 2026');
  expect(dateOf(when, 'th', 'Asia/Bangkok')).toBe('3 พ.ย. 2569');
  const later = Date.parse('2026-12-12T12:00:00Z');
  expect(lastUsedOf(when, 'en', later, 'Asia/Bangkok')).toBe('Last used Nov 3, 2026');
  // Without one, the server's.
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  expect(dateOf(when, 'en')).toBe(dateOf(when, 'en', timeZone));
});

it('says what an application may see, a scope without words by its name', () => {
  expect(accessOf(['openid', 'email', 'reports'], 'en')).toBe(
    'Can see who you are, your email address, and reports',
  );
  expect(accessOf(['phone'], 'th')).toBe('เห็นเบอร์โทรของคุณ');
});

describe('what was refused', () => {
  const of = (rest: Partial<BrowserFlow>) => accountErrorOf(flow(rest));
  const words = accountMessages.en.errors;

  it.each<[string, string]>([
    ['session_not_found', words.sessionGone],
    ['consent_not_found', words.consentGone],
    ['identifier_not_found', words.identifierGone],
    ['second_factor_not_found', words.secondFactorGone],
  ])('says of %s that the thing is gone already', (code, message) => {
    expect(of({ error: { code } })).toEqual({ message });
    expect(message).toMatch(/already/);
  });

  it('stands under the field it is about', () => {
    const error = { code: 'wrong_current_password', field: 'current_password' };
    expect(of({ error })).toEqual({
      field: 'current_password',
      message: words.wrongCurrentPassword,
    });
  });

  it.each<[Way, string]>([
    ['totp', 'code'],
    ['recovery_code', 'recovery_code'],
    ['password', 'password'],
  ])('puts a wrong proof by `tried` %s under its field', (tried, field) => {
    const error = { code: 'invalid_credentials' };
    expect(of({ step: 'reauthentication', tried, error })?.field).toBe(field);
  });

  it.each<[Way, string]>([
    ['totp', 'That code is not right. Wait for the next one in the app and try again'],
    ['recovery_code', 'That code was not accepted. Try again'],
  ])('asks for no new code where %s was not sent to anybody', (tried, message) => {
    const error = { code: 'invalid_credentials' };
    expect(of({ step: 'reauthentication', tried, error })?.message).toBe(message);
  });

  it('says of a code that was sent that the latest one counts', () => {
    const error = { code: 'invalid_code' };
    expect(of({ step: 'reauthentication_code', tried: 'code', error })?.message).toMatch(
      /latest one you received/,
    );
  });

  it('says nothing of the form of an earlier step', () => {
    expect(of({ error: { code: 'invalid_request', field: 'method' } })).toBeUndefined();
  });

  it('does not send a person who adds an app to sign in again', () => {
    const gone = flow({ step: 'enrolment', error: { code: 'no_enrolment' } });
    expect(secondStepFlowError(gone)).toEqual({ message: words.enrolmentGone });
  });
});
