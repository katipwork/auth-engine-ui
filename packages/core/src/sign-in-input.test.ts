import { getCountries } from 'libphonenumber-js/min';
import { expect, test } from 'vitest';
import { readCode, readRecoveryCode } from './one-time-code.js';
import { phoneCountries } from './phone-countries.js';
import { isPhoneCountry, toPhoneNumber } from './phone.js';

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
  ['ABCDE-23456-FGHJK', 'ABCDE23456FGHJK'],
  ['abcde23456fghjk', 'abcde23456fghjk'],
  [' ABCDE 23456 FGHJK\n', 'ABCDE23456FGHJK'],
  ['ABCDE\u201323456\u00a0FGHJK', 'ABCDE23456FGHJK'],
  ['ABCDE-๒๓๔๕๖-FGHJK', 'ABCDE23456FGHJK'],
  ['ABCDE-23456', 'ABCDE23456'],
  ['abcde 23456', 'abcde23456'],
  ['ABCDE2345', undefined],
  ['ABCDE-23456-F', undefined],
  ['ABCDE-23456-FGHJ', undefined],
  ['ABCDE-23456-FGHJKL', undefined],
  ['ABCDE_23456', undefined],
  ['กขคงจ-23456', undefined],
  ['', undefined],
])('reads the Recovery Code %j as %j', (typed, code) => {
  expect(readRecoveryCode(typed)).toBe(code);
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

test.each([
  // The 0 for calls within Thailand, typed or not.
  ['+66 081 234 5678', '+66812345678'],
  ['+66 81 234 5678', '+66812345678'],
  ['+66 (0)81 234 5678', '+66812345678'],
  // In Italy the 0 of a landline belongs to the number.
  ['+39 06 6982 1234', '+390669821234'],
  ['+39 (0)6 6982 1234', '+390669821234'],
  // The rules are those of the number's own country, not of the default one.
  ['+44 020 7946 0958', '+442079460958'],
  ['+1 213 373 4253', '+12133734253'],
])('with Thailand as the default, %j is sent as %s', async (typed, sent) => {
  expect(await toPhoneNumber(typed, 'TH')).toBe(sent);
});

test.each([
  // A country code that the rules do not know.
  '+999 1234 5678',
  // Numbers that the rules find impossible.
  '+66 81234567890',
  '+65 (0)6123 4567',
  '+1 (0)213 373 4253',
  '+66812345',
  // Nothing by either.
  '+66 81',
  '+0812345678',
  '+66812345678 ext 1',
])('%j, which the rules cannot read, is sent as without a country', async (typed) => {
  expect(await toPhoneNumber(typed, 'TH')).toBe(await toPhoneNumber(typed));
});

test('the countries that can be configured are those of the numbering data', () => {
  // The list stands apart so that checking an option loads no numbering data.
  expect([...phoneCountries].sort()).toEqual([...getCountries()].sort());
  expect(['TH', 'US'].every(isPhoneCountry)).toBe(true);
  expect(['th', 'THA', 'ZZ', '', 'TH,US'].some(isPhoneCountry)).toBe(false);
});
