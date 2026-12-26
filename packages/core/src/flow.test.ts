import { expect, test } from 'vitest';
import { AuthEngineError } from './client.js';
import { signInError } from './flow.js';

test.each([
  ['unreachable', 'unreachable'],
  ['unavailable', 'unreachable'],
  ['origin_not_allowed', 'not_available'],
  ['unexpected_response', 'not_available'],
])('the failure %s is told as %s', (code, kind) => {
  expect(signInError(new AuthEngineError(code, 400))).toEqual({ kind });
});

test('a failure that is not one of the client is not available', () => {
  expect(signInError(new TypeError('x'))).toEqual({ kind: 'not_available' });
});
