import { expect, test } from 'vitest';
import { signUpMessages } from './sign-up-messages.js';

const { en, th } = signUpMessages;

test('English and Thai have the same messages, and none is empty', () => {
  expect(Object.keys(th)).toEqual(Object.keys(en));
  for (const [key, value] of Object.entries(th)) {
    expect(typeof value).toBe(typeof en[key as keyof typeof en]);
    expect(typeof value === 'function' ? value('x') : value).not.toBe('');
  }
});

test('what is said after registering never says that a message was sent to somebody', () => {
  expect(en.codeSentEmail('a@b.test')).toMatch(/^If this email has no account yet/);
  expect(en.codeSentPhone('+66812345678')).toMatch(/^If this number has no account yet/);
  expect(th.codeSentEmail('a@b.test')).toMatch(/^ถ้าอีเมลนี้ยังไม่มีบัญชี/);
  expect(th.codeSentPhone('+66812345678')).toMatch(/^ถ้าเบอร์นี้ยังไม่มีบัญชี/);
});

test('a closed sign-up names the application where it has a name', () => {
  expect(en.closedLead('Acme')).toContain('Acme is not taking');
  expect(th.closedLead('Acme')).toContain('Acme');
  expect(en.closedLead(undefined)).not.toContain('undefined');
});
