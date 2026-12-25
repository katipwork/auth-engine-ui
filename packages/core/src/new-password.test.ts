import { expect, test } from 'vitest';
import { messages } from './messages.js';
import { checkNewPassword, isPasswordRefusal } from './new-password.js';

test('a password is counted in characters, as auth-engine counts them', () => {
  expect(checkNewPassword('1234567', 8)).toBe('password_too_short');
  expect(checkNewPassword('12345678', 8)).toBeUndefined();
  // Four characters, each of which is two units of a JavaScript string.
  expect(checkNewPassword('🔑'.repeat(4), 8)).toBe('password_too_short');
  expect(checkNewPassword('🔑'.repeat(256), 8)).toBeUndefined();
  expect(checkNewPassword('a'.repeat(257), 8)).toBe('password_too_long');
  // A Thai letter and the mark above it are two characters.
  expect(checkNewPassword('กี่กี่', 8)).toBe('password_too_short');
});

test('the minimum is that of the Tenant, and nothing is trimmed', () => {
  expect(checkNewPassword('12345678', 12)).toBe('password_too_short');
  expect(checkNewPassword('        ', 8)).toBeUndefined();
  expect(checkNewPassword('', 8)).toBe('password_too_short');
});

test('the refusals of a password are told from the others', () => {
  for (const code of ['password_too_short', 'password_too_long', 'password_breached']) {
    expect(isPasswordRefusal(code)).toBe(true);
  }
  expect(isPasswordRefusal('password_required')).toBe(false);
});

test('the hint and the refusals name the minimum, in both languages', () => {
  for (const words of [messages.en, messages.th]) {
    expect(words.passwordHint(12)).toContain('12');
    expect(words.passwordTooShort(12)).toContain('12');
    expect(words.passwordTooLong).toContain('256');
  }
});
