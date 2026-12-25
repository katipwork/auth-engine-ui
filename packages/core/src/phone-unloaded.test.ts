import { expect, test, vi } from 'vitest';
import { toPhoneNumber } from './phone.js';

// As when the script that holds the rules cannot be fetched.
vi.mock('libphonenumber-js/min', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

test.each([
  ['+66 81 234 5678', '+66812345678'],
  ['+66 081 234 5678', '+660812345678'],
  ['+66 (0)81 234 5678', '+66812345678'],
  ['+66 81', undefined],
])('without the rules, %j is sent as %s', async (typed, sent) => {
  expect(await toPhoneNumber(typed, 'TH')).toBe(sent);
});

test('without the rules, a number in a local form cannot be read, and that is told', async () => {
  await expect(toPhoneNumber('081 234 5678', 'TH')).rejects.toThrow();
});
