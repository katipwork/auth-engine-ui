import { getCountries } from 'libphonenumber-js/min';
import { expect, test } from 'vitest';
import { readCode } from './one-time-code.js';
import { phoneCountries } from './phone-countries.js';
import { isPhoneCountry, toPhoneNumber } from './phone.js';
import { signInLinkOf, withoutSignInLink } from './sign-in-link.js';
import { signInWays } from './sign-in-ways.js';

test.each([
  ['123456', '123456'],
  [' 123 456\n', '123456'],
  ['123-456', '123456'],
  ['123\u00a0\u2013456', '123456'],
  ['๐๑๒๓๔๕', '012345'],
  ['１２３４５６', '123456'],
  ['١٢٣٤٥٦', '123456'],
  ['12345', undefined],
  ['1234567', undefined],
  ['12345a', undefined],
  ['code 123456', undefined],
  ['', undefined],
])('the code %j is read as %s', (typed, code) => {
  expect(readCode(typed)).toBe(code);
});

test.each([
  ['+66812345678', '+66812345678'],
  [' +66 81-234.5678 ', '+66812345678'],
  ['+66 (0)81 234 5678', '+66812345678'],
  ['+๖๖๘๑๒๓๔๕๖๗๘', '+66812345678'],
  ['+44 20 7946 0958', '+442079460958'],
  ['081 234 5678', undefined],
  ['66812345678', undefined],
  ['+0812345678', undefined],
  ['+66 81', undefined],
  ['+66812345678 ext 1', undefined],
  ['', undefined],
])('without a country, %j is sent as %s', async (typed, sent) => {
  expect(await toPhoneNumber(typed)).toBe(sent);
});

test.each([
  ['081 234 5678', '+66812345678'],
  ['(081) 234-5678', '+66812345678'],
  ['๐๘๑ ๒๓๔ ๕๖๗๘', '+66812345678'],
  ['+1 213 373 4253', '+12133734253'],
  ['081 234', undefined],
  ['call 081 234 5678', undefined],
  ['', undefined],
])('in Thailand, %j is sent as %s', async (typed, sent) => {
  expect(await toPhoneNumber(typed, 'TH')).toBe(sent);
});

test('the countries that can be configured are those of the numbering data', () => {
  // The list stands apart so that checking an option loads no numbering data.
  expect([...phoneCountries].sort()).toEqual([...getCountries()].sort());
  expect(['TH', 'US'].every(isPhoneCountry)).toBe(true);
  expect(['th', 'THA', 'ZZ', '', 'TH,US'].some(isPhoneCountry)).toBe(false);
});

const linkOf = (search: string) => signInLinkOf(new URLSearchParams(search));

test('a link has one of each value', () => {
  expect(linkOf('a=1&challenge_id=chl_1&code=123456')).toEqual({
    challengeId: 'chl_1',
    code: '123456',
  });
});

test.each([
  'challenge_id=chl_1',
  'code=123456',
  'challenge_id=&code=123456',
  'challenge_id=chl_1&code=',
  'challenge_id=chl_1&challenge_id=chl_2&code=123456',
  'challenge_id=chl_1&code=123456&code=123456',
  `challenge_id=${'a'.repeat(257)}&code=123456`,
  `challenge_id=chl_1&code=${'1'.repeat(257)}`,
])('%j is not a link', (search) => {
  expect(linkOf(search)).toBeUndefined();
});

test.each([
  ['?challenge_id=chl_1&code=123456', ''],
  ['?next=%2Fa%20b&code=1&x&challenge_id=chl&y=a+b', '?next=%2Fa%20b&x&y=a+b'],
  ['?challenge%5Fid=chl&code=1&codes=2', '?codes=2'],
])('the two values leave %j, and nothing else changes', (search, left) => {
  expect(withoutSignInLink(search)).toBe(left);
});

const options = (kinds: ('email' | 'phone')[], codes: 'enabled' | 'disabled') =>
  ({ identifier_kinds: kinds, email_code_sign_in: codes }) as never;

test.each([
  [options(['email'], 'disabled'), { email: true, emailCode: false, phone: false }],
  [options(['email'], 'enabled'), { email: true, emailCode: true, phone: false }],
  [options(['email', 'phone'], 'disabled'), { email: true, emailCode: false, phone: true }],
  [options(['phone'], 'enabled'), { email: false, emailCode: false, phone: true }],
  [undefined, { email: true, emailCode: false, phone: false }],
])('the ways in of %j', (of, ways) => {
  expect(signInWays(of)).toEqual(ways);
});
