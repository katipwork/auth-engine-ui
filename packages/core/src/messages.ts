import { codeMessages, type CodeMessages } from './code-messages.js';
import { passwordMessages, type PasswordMessages } from './password-messages.js';

/** The words of the pages. `default_language` of a Tenant is one of these. */
export type Language = 'en' | 'th';

export interface Messages extends CodeMessages, PasswordMessages {
  signIn: string;
  signInLead: string;
  email: string;
  password: string;
  show: string;
  hide: string;
  showPassword: string;
  hidePassword: string;
  enterEmail: string;
  enterPassword: string;
  wrongCredentials: string;
  unreachable: string;
  notAvailable: string;
  unsupportedStep: string;
  wait: (seconds: number) => string;
}

// From a minute up, in whole minutes rounded up, so that nobody is told to try too soon.
const time = (seconds: number) =>
  seconds < 60 ? ([seconds, 'second'] as const) : ([Math.ceil(seconds / 60), 'minute'] as const);

const english = (seconds: number) => {
  const [count, unit] = time(seconds);
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
};

const thai = (seconds: number) => {
  const [count, unit] = time(seconds);
  return `${count} ${unit === 'second' ? 'วินาที' : 'นาที'}`;
};

// What a button is called begins with the word it shows, as a word of its own, so that somebody
// who speaks to their computer can name it. Thai needs the space for that.
export const messages: Record<Language, Messages> = {
  en: {
    ...codeMessages.en,
    ...passwordMessages.en,
    signIn: 'Sign in',
    signInLead: 'Good to see you again',
    email: 'Email',
    password: 'Password',
    show: 'Show',
    hide: 'Hide',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    enterEmail: 'Enter a full email, such as ada@example.com',
    enterPassword: 'Enter your password',
    wrongCredentials: 'The email or password is not right',
    unreachable: 'We cannot reach the sign-in service. Try again in a moment',
    notAvailable: 'Signing in is not available',
    unsupportedStep: 'This account needs a step that is not supported here yet',
    wait: (seconds) => `Too many tries. You can try again in ${english(seconds)}`,
  },
  th: {
    ...codeMessages.th,
    ...passwordMessages.th,
    signIn: 'เข้าสู่ระบบ',
    signInLead: 'ยินดีต้อนรับกลับมา',
    email: 'อีเมล',
    password: 'รหัสผ่าน',
    show: 'แสดง',
    hide: 'ซ่อน',
    showPassword: 'แสดง รหัสผ่าน',
    hidePassword: 'ซ่อน รหัสผ่าน',
    enterEmail: 'กรอกอีเมลให้ครบ เช่น ada@example.com',
    enterPassword: 'ใส่รหัสผ่าน',
    wrongCredentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    unreachable: 'ติดต่อระบบเข้าสู่ระบบไม่ได้ ลองใหม่อีกครั้งในอีกสักครู่',
    notAvailable: 'ขณะนี้ยังเข้าสู่ระบบไม่ได้',
    unsupportedStep: 'บัญชีนี้ต้องทำขั้นตอนเพิ่มเติม ซึ่งหน้านี้ยังไม่รองรับ',
    wait: (seconds) => `ลองผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก ${thai(seconds)}`,
  },
};
