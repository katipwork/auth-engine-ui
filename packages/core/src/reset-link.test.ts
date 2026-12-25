import { expect, test } from 'vitest';
import { resetTokenOf, withoutResetToken } from './reset-link.js';

const of = (search: string) => resetTokenOf(new URLSearchParams(search));

test('one token is a link', () => {
  expect(of('token=abc&from=mail')).toBe('abc');
});

test.each([
  ['none', 'from=mail'],
  ['an empty one', 'token='],
  ['two', 'token=a&token=b'],
  ['one far too long', `token=${'a'.repeat(257)}`],
])('%s is no link', (_, search) => {
  expect(of(search)).toBeUndefined();
});

test('every token leaves the query, and everything else is written as it was', () => {
  expect(withoutResetToken('?from=mail%20box&token=a&tag=a+b&tok%65n=b')).toBe(
    '?from=mail%20box&tag=a+b',
  );
  expect(withoutResetToken('?token=a')).toBe('');
});
