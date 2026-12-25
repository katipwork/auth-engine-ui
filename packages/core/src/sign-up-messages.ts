import type { Language } from './messages.js';

/** The words of signing up. Those it has in common with signing in are in `messages`. */
export interface SignUpMessages {
  /** Before the link from the sign-in page. */
  noAccount: string;
  signUp: string;
  /** Before the link back to signing in. */
  haveAccount: string;
  heading: string;
  lead: string;
  passwordlessLead: string;
  phoneLead: string;
  createAccount: string;
  withoutPassword: string;
  withPassword: string;
  emailTaken: string;
  phoneTaken: string;
  codeSentEmail: (email: string) => string;
  codeSentPhone: (phone: string) => string;
  confirmAndGoOn: string;
  linkHeading: string;
  linkLead: string;
  brokenLink: string;
  signUpAgain: string;
  closedHeading: string;
  /** With the name of the application, or words that need none. */
  closedLead: (appName: string | undefined) => string;
  notAvailable: string;
  /** For an account that is made and whose second step ended before it was done. */
  finishHeading: string;
  finishLead: string;
}

export const signUpMessages: Record<Language, SignUpMessages> = {
  en: {
    noAccount: 'No account yet?',
    signUp: 'Sign up',
    haveAccount: 'Already have an account?',
    heading: 'Create an account',
    lead: 'We will send a code to check your email',
    passwordlessLead:
      'We will send a 6-digit code to check your email. Next time, you sign in with a code by email',
    phoneLead: 'We will send a 6-digit code by SMS. No password needed',
    createAccount: 'Create account',
    withoutPassword: 'Sign up without a password',
    withPassword: 'Set a password too',
    emailTaken: 'This email already has an account. Sign in instead',
    phoneTaken: 'This number already has an account. Sign in instead',
    codeSentEmail: (email) => `If this email has no account yet, we sent a code to ${email}`,
    codeSentPhone: (phone) => `If this number has no account yet, we sent a code to ${phone}`,
    confirmAndGoOn: 'Confirm and go on',
    linkHeading: 'Confirm your email',
    linkLead:
      'Press the button to confirm your email and go on. If you did not sign up, close this page',
    brokenLink: 'This link no longer works. If you already confirmed, sign in',
    signUpAgain: 'Sign up again',
    closedHeading: 'Sign-up is closed',
    closedLead: (appName) =>
      appName === undefined
        ? 'New accounts are not being taken here. If you have one, sign in as usual'
        : `${appName} is not taking new accounts here. If you have one, sign in as usual`,
    notAvailable: 'Signing up is not available',
    finishHeading: 'Sign in to finish',
    finishLead: 'Your account is made. Sign in to finish setting it up',
  },
  th: {
    noAccount: 'ยังไม่มีบัญชี?',
    signUp: 'สมัครสมาชิก',
    haveAccount: 'มีบัญชีแล้ว?',
    heading: 'สร้างบัญชี',
    lead: 'เราจะส่งรหัสไปยืนยันอีเมลของคุณ',
    passwordlessLead: 'เราจะส่งรหัส 6 หลักไปยืนยันอีเมล ครั้งต่อไปก็เข้าสู่ระบบด้วยรหัสทางอีเมล',
    phoneLead: 'เราจะส่งรหัส 6 หลักไปทาง SMS ไม่ต้องตั้งรหัสผ่าน',
    createAccount: 'สร้างบัญชี',
    withoutPassword: 'สมัครโดยไม่ตั้งรหัสผ่าน',
    withPassword: 'ตั้งรหัสผ่านด้วย',
    emailTaken: 'อีเมลนี้มีบัญชีอยู่แล้ว เข้าสู่ระบบแทนได้เลย',
    phoneTaken: 'เบอร์นี้มีบัญชีอยู่แล้ว เข้าสู่ระบบแทนได้เลย',
    codeSentEmail: (email) => `ถ้าอีเมลนี้ยังไม่มีบัญชี เราส่งรหัสไปที่ ${email} แล้ว`,
    codeSentPhone: (phone) => `ถ้าเบอร์นี้ยังไม่มีบัญชี เราส่งรหัสไปที่ ${phone} แล้ว`,
    confirmAndGoOn: 'ยืนยันและเข้าใช้งาน',
    linkHeading: 'ยืนยันอีเมลของคุณ',
    linkLead: 'กดปุ่มเพื่อยืนยันอีเมลและเข้าใช้งาน ถ้าคุณไม่ได้สมัคร ปิดหน้านี้ได้เลย',
    brokenLink: 'ลิงก์นี้ใช้ไม่ได้แล้ว ถ้าเคยยืนยันแล้ว เข้าสู่ระบบได้เลย',
    signUpAgain: 'สมัครอีกครั้ง',
    closedHeading: 'ยังไม่เปิดรับสมัคร',
    closedLead: (appName) =>
      appName === undefined
        ? 'ตอนนี้ยังไม่เปิดให้สมัครเอง ถ้ามีบัญชีอยู่แล้ว เข้าสู่ระบบได้ตามปกติ'
        : `ตอนนี้ ${appName} ไม่ได้เปิดให้สมัครเอง ถ้ามีบัญชีอยู่แล้ว เข้าสู่ระบบได้ตามปกติ`,
    notAvailable: 'ขณะนี้ยังสมัครสมาชิกไม่ได้',
    finishHeading: 'เข้าสู่ระบบเพื่อทำต่อ',
    finishLead: 'สร้างบัญชีแล้ว เข้าสู่ระบบเพื่อตั้งค่าให้เสร็จ',
  },
};
