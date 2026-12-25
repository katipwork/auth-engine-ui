import type { Language } from './messages.js';

/**
 * The words of the second step. Those it has in common with the first are in `messages`, as are
 * the wait and the failures of reaching auth-engine.
 */
export interface SecondStepMessages {
  ended: string;
  enterCode: string;
  factorHeading: string;
  factorLead: string;
  useRecoveryCode: string;
  codeRefused: string;
  recoveryHeading: string;
  recoveryLead: string;
  recoveryCode: string;
  enterRecoveryCode: string;
  recoveryCodeRefused: string;
  useApp: string;
  enrolHeading: string;
  /** With the name of the application, or words that need none. */
  enrolLead: (appName: string | undefined) => string;
  scan: string;
  /** In the place of `scan` where the QR code cannot be drawn. */
  typeKey: string;
  copyKey: string;
  keyCopyFailed: string;
  qrCode: string;
  preparing: string;
  wrongCode: string;
  enrolmentExpired: string;
  newQrCode: string;
  tryAgain: string;
  codesHeading: string;
  codesLead: string;
  copy: string;
  copied: string;
  copyFailed: string;
  download: string;
  saved: string;
  tickSaved: string;
  goOn: string;
  addEmailHeading: string;
  addEmailLead: string;
  addPhoneHeading: string;
  addPhoneLead: string;
  /** auth-engine does not say whether it sent one, so neither do these. */
  codeSentEmail: (email: string) => string;
  codeSentPhone: (phone: string) => string;
  emailHeld: string;
  phoneHeld: string;
}

export const secondStepMessages: Record<Language, SecondStepMessages> = {
  en: {
    ended: 'This sign-in has ended. Sign in again',
    enterCode: 'Enter the 6 digits',
    factorHeading: 'Confirm it is you',
    factorLead: 'Open your authenticator app and enter the 6 digits it shows',
    useRecoveryCode: 'Use a recovery code instead',
    codeRefused: 'That code was not accepted. Wait for the next one in the app and try again',
    recoveryHeading: 'Use a recovery code',
    recoveryLead: 'Enter one of the codes you saved when you added your authenticator app',
    recoveryCode: 'Recovery code',
    enterRecoveryCode: 'Enter the whole code, such as ABCDE-23456',
    recoveryCodeRefused: 'That recovery code was not accepted. Each works once',
    useApp: 'Use your authenticator app instead',
    enrolHeading: 'Add an authenticator app',
    enrolLead: (appName) =>
      `${appName ? `${appName} asks` : 'We ask'} every account for a second step. ` +
      'Use an app such as Google Authenticator or 1Password',
    scan: 'Scan this QR code with the app, or type this key',
    typeKey: 'Type this key in the app',
    copyKey: 'Copy key',
    keyCopyFailed: 'Copying did not work here. Select the key and copy it',
    qrCode: 'QR code for your authenticator app',
    preparing: 'Preparing your QR code',
    wrongCode: 'That code is not right. Wait for the next one in the app and try again',
    enrolmentExpired: 'This QR code has run out. Get a new one and scan it in the app',
    newQrCode: 'Show a new QR code',
    tryAgain: 'Try again',
    codesHeading: 'Keep your recovery codes',
    codesLead:
      'They let you in if you lose your phone. Each works once, and this is the only time we show them',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copying did not work here. Select the codes and copy them, or download them',
    download: 'Download',
    saved: 'I have saved these codes',
    tickSaved: 'Save the codes, then tick the box',
    goOn: 'Continue',
    addEmailHeading: 'Add an email address',
    addEmailLead: 'This account needs an email address before you can go on',
    addPhoneHeading: 'Add a phone number',
    addPhoneLead: 'This account needs a phone number before you can go on',
    codeSentEmail: (email) => `If this address can be used, we sent a code to ${email}`,
    codeSentPhone: (phone) => `If this number can be used, we sent a code to ${phone}`,
    emailHeld: 'This account already has this address',
    phoneHeld: 'This account already has this number',
  },
  th: {
    ended: 'การเข้าสู่ระบบครั้งนี้สิ้นสุดแล้ว กรุณาเข้าสู่ระบบใหม่',
    enterCode: 'ใส่ตัวเลข 6 หลัก',
    factorHeading: 'ยืนยันว่าเป็นคุณ',
    factorLead: 'เปิดแอปยืนยันตัวตน แล้วใส่รหัส 6 หลักที่แสดงอยู่',
    useRecoveryCode: 'ใช้รหัสกู้คืนแทน',
    codeRefused: 'ใช้รหัสนี้ไม่ได้ รอรหัสใหม่ในแอปแล้วลองอีกครั้ง',
    recoveryHeading: 'ใช้รหัสกู้คืน',
    recoveryLead: 'ใส่รหัสหนึ่งชุดที่คุณเก็บไว้ตอนเพิ่มแอปยืนยันตัวตน',
    recoveryCode: 'รหัสกู้คืน',
    enterRecoveryCode: 'ใส่รหัสให้ครบ เช่น ABCDE-23456',
    recoveryCodeRefused: 'ใช้รหัสกู้คืนนี้ไม่ได้ แต่ละรหัสใช้ได้ครั้งเดียว',
    useApp: 'ใช้แอปยืนยันตัวตนแทน',
    enrolHeading: 'เพิ่มแอปยืนยันตัวตน',
    enrolLead: (appName) =>
      `${appName ? `${appName} ขอให้` : 'เราขอให้'}ทุกบัญชีมีขั้นที่สอง ` +
      'ใช้แอปอย่าง Google Authenticator หรือ 1Password',
    scan: 'สแกน QR นี้ด้วยแอป หรือพิมพ์รหัสนี้เอง',
    typeKey: 'พิมพ์รหัสนี้ในแอป',
    copyKey: 'คัดลอกรหัส',
    keyCopyFailed: 'คัดลอกที่นี่ไม่ได้ เลือกรหัสแล้วคัดลอกเอง',
    qrCode: 'QR code สำหรับแอปยืนยันตัวตน',
    preparing: 'กำลังเตรียม QR code',
    wrongCode: 'รหัสไม่ถูกต้อง รอรหัสใหม่ในแอปแล้วลองอีกครั้ง',
    enrolmentExpired: 'QR นี้หมดอายุแล้ว ขอ QR ใหม่แล้วสแกนในแอปอีกครั้ง',
    newQrCode: 'แสดง QR ใหม่',
    tryAgain: 'ลองอีกครั้ง',
    codesHeading: 'เก็บรหัสกู้คืนไว้',
    codesLead: 'ใช้เข้าสู่ระบบได้เมื่อโทรศัพท์หาย แต่ละรหัสใช้ได้ครั้งเดียว และเราจะแสดงให้เห็นครั้งนี้ครั้งเดียว',
    copy: 'คัดลอก',
    copied: 'คัดลอกแล้ว',
    copyFailed: 'คัดลอกที่นี่ไม่ได้ เลือกรหัสแล้วคัดลอกเอง หรือดาวน์โหลด',
    download: 'ดาวน์โหลด',
    saved: 'ฉันเก็บรหัสเหล่านี้ไว้แล้ว',
    tickSaved: 'เก็บรหัสไว้ก่อน แล้วติ๊กช่องนี้',
    goOn: 'ไปต่อ',
    addEmailHeading: 'เพิ่มอีเมล',
    addEmailLead: 'บัญชีนี้ต้องมีอีเมลก่อนจึงจะเข้าใช้งานได้',
    addPhoneHeading: 'เพิ่มเบอร์โทรศัพท์',
    addPhoneLead: 'บัญชีนี้ต้องมีเบอร์โทรศัพท์ก่อนจึงจะเข้าใช้งานได้',
    codeSentEmail: (email) => `ถ้าใช้อีเมลนี้ได้ เราส่งรหัสไปที่ ${email} แล้ว`,
    codeSentPhone: (phone) => `ถ้าใช้เบอร์นี้ได้ เราส่งรหัสไปที่ ${phone} แล้ว`,
    emailHeld: 'บัญชีนี้มีอีเมลนี้อยู่แล้ว',
    phoneHeld: 'บัญชีนี้มีเบอร์นี้อยู่แล้ว',
  },
};
