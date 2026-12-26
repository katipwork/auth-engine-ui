import type { Language } from './messages.js';

/** The words of asking for a link, and of choosing a password with it. */
export interface PasswordResetMessages {
  /** Beside the password of the sign-in page. */
  forgotLink: string;
  forgotHeading: string;
  forgotLead: string;
  sendLink: string;
  unknownAddress: string;
  cannotSend: string;
  /** For a Tenant that takes no email addresses, where there is nothing to do. */
  noEmail: string;
  sentHeading: string;
  sentLead: (email: string) => string;
  resetHeading: string;
  resetLead: string;
  newPassword: string;
  savePassword: string;
  welcomeHeading: string;
  welcomeLead: string;
  setPassword: string;
  expiredHeading: string;
  expiredLead: string;
  noLinkHeading: string;
  noLinkLeadAlone: string;
  askNewLink: string;
  resetDone: string;
  invitationDone: string;
}

export const passwordResetMessages: Record<Language, PasswordResetMessages> = {
  en: {
    forgotLink: 'Forgot password?',
    forgotHeading: 'Forgot your password',
    forgotLead: 'Enter your account’s email and we will send a link to set a new one',
    sendLink: 'Send link',
    unknownAddress: 'No account uses this email address',
    cannotSend: 'We cannot send a link right now',
    noEmail: 'A password cannot be reset by email here',
    sentHeading: 'Check your email',
    sentLead: (email) =>
      `If an account uses ${email}, we sent a link to set a new password. If you cannot find it, look in spam`,
    resetHeading: 'Set a new password',
    resetLead: 'Saving it signs you out on every device',
    newPassword: 'New password',
    savePassword: 'Save password',
    welcomeHeading: 'Welcome',
    welcomeLead: 'An account is ready for you. Set a password to start',
    setPassword: 'Set password',
    expiredHeading: 'This link no longer works',
    expiredLead:
      'It may have run out, been used, or been replaced by a newer one. Ask for a new link to set your password',
    noLinkHeading: 'This link does not work',
    noLinkLeadAlone: 'Open the link in your email',
    askNewLink: 'Ask for a new link',
    resetDone: 'Your password is set and every device is signed out. Sign in with the new password',
    invitationDone: 'Your password is set. Sign in with it',
  },
  th: {
    forgotLink: 'ลืมรหัสผ่าน?',
    forgotHeading: 'ลืมรหัสผ่าน',
    forgotLead: 'ใส่อีเมลของบัญชี แล้วเราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้',
    sendLink: 'ส่งลิงก์',
    unknownAddress: 'ไม่มีบัญชีที่ใช้อีเมลนี้',
    cannotSend: 'ขณะนี้ส่งลิงก์ไม่ได้',
    noEmail: 'ที่นี่ตั้งรหัสผ่านใหม่ทางอีเมลไม่ได้',
    sentHeading: 'ดูอีเมลของคุณ',
    sentLead: (email) => `ถ้ามีบัญชีที่ใช้ ${email} เราส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปแล้ว ถ้าไม่เจอ ลองดูในอีเมลขยะ`,
    resetHeading: 'ตั้งรหัสผ่านใหม่',
    resetLead: 'เมื่อบันทึกแล้ว ทุกอุปกรณ์ที่เข้าสู่ระบบอยู่จะถูกออกจากระบบ',
    newPassword: 'รหัสผ่านใหม่',
    savePassword: 'บันทึกรหัสผ่าน',
    welcomeHeading: 'ยินดีต้อนรับ',
    welcomeLead: 'มีบัญชีเตรียมไว้ให้คุณแล้ว ตั้งรหัสผ่านเพื่อเริ่มใช้งาน',
    setPassword: 'ตั้งรหัสผ่าน',
    expiredHeading: 'ลิงก์นี้ใช้ไม่ได้แล้ว',
    expiredLead: 'ลิงก์อาจหมดอายุ ถูกใช้ไปแล้ว หรือมีลิงก์ใหม่กว่า ขอลิงก์ใหม่เพื่อตั้งรหัสผ่าน',
    noLinkHeading: 'ลิงก์นี้ใช้ไม่ได้',
    noLinkLeadAlone: 'เปิดลิงก์จากอีเมล',
    askNewLink: 'ขอลิงก์ใหม่',
    resetDone: 'ตั้งรหัสผ่านแล้ว และออกจากระบบทุกอุปกรณ์แล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย',
    invitationDone: 'ตั้งรหัสผ่านแล้ว เข้าสู่ระบบด้วยรหัสผ่านนี้ได้เลย',
  },
};
