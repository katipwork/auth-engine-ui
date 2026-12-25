import { expect, test } from 'vitest';
import { messages } from './messages.js';

test('English and Thai have the same messages, and none is empty', () => {
  expect(Object.keys(messages.th)).toEqual(Object.keys(messages.en));
  for (const [key, value] of Object.entries(messages.th)) {
    const english = messages.en[key as keyof typeof messages.en];
    expect(typeof value).toBe(typeof english);
    expect(typeof value === 'function' ? value(1) : value).not.toBe('');
  }
});

test('a wait is told in seconds below a minute and in minutes rounded up from there', () => {
  expect([1, 30, 59, 60, 61, 900].map((s) => messages.en.wait(s))).toEqual(
    ['1 second', '30 seconds', '59 seconds', '1 minute', '2 minutes', '15 minutes'].map(
      (time) => `Too many tries. You can try again in ${time}`,
    ),
  );
  expect(messages.th.wait(28)).toBe('ลองผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก 28 วินาที');
  expect(messages.th.wait(120)).toBe('ลองผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก 2 นาที');
});
