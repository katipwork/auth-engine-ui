import { maxPasswordLength } from './new-password.js';

/** The words of a field for a new password, beside those of the field for a password. */
export interface PasswordMessages {
  passwordHint: (minLength: number) => string;
  passwordTooShort: (minLength: number) => string;
  passwordTooLong: string;
  passwordBreached: string;
}

export const passwordMessages: { en: PasswordMessages; th: PasswordMessages } = {
  en: {
    passwordHint: (minLength) => `At least ${minLength} characters`,
    passwordTooShort: (minLength) => `Use at least ${minLength} characters`,
    passwordTooLong: `Use ${maxPasswordLength} characters or fewer`,
    passwordBreached: 'This password has appeared in a data breach. Choose another',
  },
  th: {
    passwordHint: (minLength) => `อย่างน้อย ${minLength} ตัวอักษร`,
    passwordTooShort: (minLength) => `ใช้อย่างน้อย ${minLength} ตัวอักษร`,
    passwordTooLong: `ใช้ไม่เกิน ${maxPasswordLength} ตัวอักษร`,
    passwordBreached: 'รหัสผ่านนี้เคยหลุดในข้อมูลรั่วไหล กรุณาใช้รหัสผ่านอื่น',
  },
};
