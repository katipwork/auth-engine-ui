import { expect, test } from 'vitest';
import { messages } from './messages.js';

test.each([
  [1, '1 second', '1 วินาที'],
  [48, '48 seconds', '48 วินาที'],
  [61, '2 minutes', '2 นาที'],
  [3600, '1 hour', '1 ชั่วโมง'],
  [50_000, '14 hours', '14 ชั่วโมง'],
])('a wait of %i seconds for an SMS', (seconds, en, th) => {
  expect(messages.en.smsLimit(seconds)).toContain(`in ${en}`);
  expect(messages.th.smsLimit(seconds)).toContain(th);
});

test('without a wait to give, no number is made up', () => {
  expect(messages.en.smsLimit()).not.toMatch(/\d/);
  expect(messages.th.smsLimit()).not.toMatch(/\d/);
});

test('what is said of a code never says that one was sent to somebody', () => {
  expect(messages.en.codeSentEmail('a@b.test')).toMatch(/^If an account uses this address/);
  expect(messages.en.codeSentPhone('+66812345678')).toMatch(/^If an account uses this number/);
  expect(messages.th.codeSentEmail('a@b.test')).toMatch(/^ถ้ามีบัญชี/);
  expect(messages.th.codeSentPhone('+66812345678')).toMatch(/^ถ้ามีบัญชี/);
});

test('the minute before "Send again" is counted in seconds, from its first', () => {
  expect(messages.en.sendAgainIn(60)).toBe('You can send again in 60 seconds');
  expect(messages.th.sendAgainIn(60)).toBe('ส่งรหัสอีกครั้งได้ในอีก 60 วินาที');
  // A wait that auth-engine gave may be far longer.
  expect(messages.en.sendAgainIn(300)).toBe('You can send again in 5 minutes');
});
