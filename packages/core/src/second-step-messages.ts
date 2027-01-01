import type { Language } from './messages.js';

/**
 * The words of the second step. Those it has in common with the first are in `messages`, as are
 * the wait and the failures of reaching auth-engine.
 */
/** The ways of the step `recovery_choice`, by the `method` of the flow. */
export type RecoveryChoice = 'new_second_factor' | 'keep_second_factor' | 'remove_second_factor';

export interface SecondStepMessages {
  ended: string;
  enterCode: string;
  factorHeading: string;
  factorLead: string;
  useRecoveryCode: string;
  recoveryHeading: string;
  recoveryLead: string;
  recoveryCode: string;
  enterRecoveryCode: string;
  useApp: string;
  enrolHeading: string;
  choiceHeading: string;
  /** That the code is used up, and that an email was sent about it. */
  choiceLead: string;
  /** The name of each button, and the line under it that says what follows. */
  choices: Record<RecoveryChoice, { name: string; line: string }>;
  /** Over the buttons, where the one that was pressed is no longer offered. */
  choiceUnavailable: string;
  /** At an Enrolment that was chosen after a Recovery Code. */
  replaceHeading: string;
  replaceLead: string;
  keepInstead: string;
  replaceUnavailable: string;
  /** With the name of the application, or words that need none. */
  enrolLead: (appName: string | undefined) => string;
  scan: string;
  /** In the place of `scan` where the QR code cannot be drawn. */
  typeKey: string;
  copyKey: string;
  keyCopyFailed: string;
  qrCode: string;
  wrongCode: string;
  codesHeading: string;
  codesLead: string;
  copy: string;
  copied: string;
  copyFailed: string;
  download: string;
  saved: string;
  tickSaved: string;
  goOn: string;
  /** The words of the one new code that a person who kept their app is shown. */
  newCodeHeading: string;
  newCodeLead: string;
  newCodeCopyFailed: string;
  newCodeSaved: string;
  newCodeTickSaved: string;
  addEmailHeading: string;
  addEmailLead: string;
  addPhoneHeading: string;
  addPhoneLead: string;
  /** auth-engine does not say whether it sent one, so neither do these. */
  codeSentEmail: (email: string) => string;
  codeSentPhone: (phone: string) => string;
  emailHeld: string;
  phoneHeld: string;
  /** Where required Traits are asked for. */
  traitsHeading: string;
}

export const secondStepMessages: Record<Language, SecondStepMessages> = {
  en: {
    ended: 'This sign-in has ended. Sign in again',
    enterCode: 'Enter the 6 digits',
    factorHeading: 'Confirm it is you',
    factorLead: 'Open your authenticator app and enter the 6 digits it shows',
    useRecoveryCode: 'Lost your authenticator app? Use a recovery code',
    recoveryHeading: 'Use a recovery code',
    recoveryLead:
      'Enter one of the codes you saved when you added your authenticator app. Each works once',
    recoveryCode: 'Recovery code',
    enterRecoveryCode: 'Enter the whole code, such as ABCDE-23456-FGHJK',
    useApp: 'Use your authenticator app instead',
    choiceHeading: 'Your recovery code was accepted',
    choiceLead:
      'That code is used up, and we have sent you an email about it. Choose what to do about your ' +
      'authenticator app',
    choices: {
      new_second_factor: {
        name: 'Set up a new authenticator app',
        line: 'For a lost or new phone. The app you had stops working once the new one is confirmed',
      },
      keep_second_factor: {
        name: 'Keep the app I have',
        line: 'You still have it. You get one new recovery code in place of the one you used',
      },
      remove_second_factor: {
        name: 'Stop using an authenticator app',
        line: 'From now on you sign in without a second step',
      },
    },
    choiceUnavailable: 'That choice is not available now. Choose one of these',
    replaceHeading: 'Set up a new authenticator app',
    replaceLead: 'The app you had stops working once you confirm a code from this one',
    keepInstead: 'Keep the app I have instead',
    replaceUnavailable: 'A new authenticator app cannot be set up right now',
    enrolHeading: 'Add an authenticator app',
    enrolLead: (appName) =>
      `${appName ? `${appName} asks` : 'We ask'} every account for a second step. ` +
      'Use an app such as Google Authenticator or 1Password',
    scan: 'Scan this QR code with the app, or type this key',
    typeKey: 'Type this key in the app',
    copyKey: 'Copy key',
    keyCopyFailed: 'Copying did not work here. Select the key and copy it',
    qrCode: 'QR code for your authenticator app',
    wrongCode: 'That code is not right. Wait for the next one in the app and try again',
    codesHeading: 'Keep your recovery codes',
    codesLead:
      'They let you in if you lose your phone. Each works once, any codes you had before no longer ' +
      'work, and this is the only time we show them',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copying did not work here. Select the codes and copy them, or download them',
    download: 'Download',
    saved: 'I have saved these codes',
    tickSaved: 'Save the codes, then tick the box',
    goOn: 'Continue',
    newCodeHeading: 'Keep your new recovery code',
    newCodeLead:
      'It takes the place of the one you just used. Your other codes still work, and this is the ' +
      'only time we show it',
    newCodeCopyFailed: 'Copying did not work here. Select the code and copy it, or download it',
    newCodeSaved: 'I have saved this code',
    newCodeTickSaved: 'Save the code, then tick the box',
    addEmailHeading: 'Add an email address',
    addEmailLead: 'This account needs an email address before you can go on',
    addPhoneHeading: 'Add a phone number',
    addPhoneLead: 'This account needs a phone number before you can go on',
    codeSentEmail: (email) => `If this address can be used, we sent a code to ${email}`,
    codeSentPhone: (phone) => `If this number can be used, we sent a code to ${phone}`,
    emailHeld: 'This account already has this address',
    phoneHeld: 'This account already has this number',
    traitsHeading: 'A little more about you',
  },
  th: {
    ended: 'การเข้าสู่ระบบครั้งนี้สิ้นสุดแล้ว กรุณาเข้าสู่ระบบใหม่',
    enterCode: 'ใส่ตัวเลข 6 หลัก',
    factorHeading: 'ยืนยันว่าเป็นคุณ',
    factorLead: 'เปิดแอปยืนยันตัวตน แล้วใส่รหัส 6 หลักที่แสดงอยู่',
    useRecoveryCode: 'แอปยืนยันตัวตนหาย? ใช้รหัสกู้คืน',
    recoveryHeading: 'ใช้รหัสกู้คืน',
    recoveryLead: 'ใส่รหัสหนึ่งชุดที่คุณเก็บไว้ตอนเพิ่มแอปยืนยันตัวตน รหัสแต่ละชุดใช้ได้ครั้งเดียว',
    recoveryCode: 'รหัสกู้คืน',
    enterRecoveryCode: 'ใส่รหัสให้ครบ เช่น ABCDE-23456-FGHJK',
    useApp: 'ใช้แอปยืนยันตัวตนแทน',
    choiceHeading: 'รหัสกู้คืนถูกต้อง',
    choiceLead: 'รหัสชุดนั้นใช้ไปแล้ว และเราส่งอีเมลแจ้งคุณแล้ว เลือกว่าจะทำอย่างไรกับแอปยืนยันตัวตน',
    choices: {
      new_second_factor: {
        name: 'ตั้งแอปยืนยันตัวตนใหม่',
        line: 'โทรศัพท์หายหรือเปลี่ยนเครื่อง แอปเดิมจะเลิกใช้ได้เมื่อยืนยันแอปใหม่แล้ว',
      },
      keep_second_factor: {
        name: 'ใช้แอปเดิมต่อ',
        line: 'ยังมีแอปเดิมอยู่ คุณจะได้รหัสกู้คืนใหม่ 1 ชุดแทนชุดที่ใช้ไป',
      },
      remove_second_factor: {
        name: 'เลิกใช้แอปยืนยันตัวตน',
        line: 'ต่อไปคุณจะเข้าสู่ระบบโดยไม่มีขั้นที่สอง',
      },
    },
    choiceUnavailable: 'ตอนนี้เลือกแบบนั้นไม่ได้แล้ว เลือกจากตัวเลือกด้านล่าง',
    replaceHeading: 'ตั้งแอปยืนยันตัวตนใหม่',
    replaceLead: 'แอปเดิมจะเลิกใช้ได้เมื่อคุณยืนยันรหัสจากแอปใหม่',
    keepInstead: 'ใช้แอปเดิมต่อแทน',
    replaceUnavailable: 'ตอนนี้ตั้งแอปยืนยันตัวตนใหม่ไม่ได้',
    enrolHeading: 'เพิ่มแอปยืนยันตัวตน',
    enrolLead: (appName) =>
      `${appName ? `${appName} ขอให้` : 'เราขอให้'}ทุกบัญชีมีขั้นที่สอง ` +
      'ใช้แอปอย่าง Google Authenticator หรือ 1Password',
    scan: 'สแกน QR นี้ด้วยแอป หรือพิมพ์รหัสนี้เอง',
    typeKey: 'พิมพ์รหัสนี้ในแอป',
    copyKey: 'คัดลอกรหัส',
    keyCopyFailed: 'คัดลอกที่นี่ไม่ได้ เลือกรหัสแล้วคัดลอกเอง',
    qrCode: 'QR code สำหรับแอปยืนยันตัวตน',
    wrongCode: 'รหัสไม่ถูกต้อง รอรหัสใหม่ในแอปแล้วลองอีกครั้ง',
    codesHeading: 'เก็บรหัสกู้คืนของคุณ',
    codesLead:
      'ใช้เข้าได้เมื่อโทรศัพท์หาย แต่ละชุดใช้ได้ครั้งเดียว รหัสที่เคยได้ก่อนหน้านี้ใช้ไม่ได้แล้ว และเราแสดงให้ดูครั้งนี้ครั้งเดียว',
    copy: 'คัดลอก',
    copied: 'คัดลอกแล้ว',
    copyFailed: 'คัดลอกที่นี่ไม่ได้ เลือกรหัสแล้วคัดลอกเอง หรือดาวน์โหลด',
    download: 'ดาวน์โหลด',
    saved: 'ฉันเก็บรหัสเหล่านี้แล้ว',
    tickSaved: 'เก็บรหัสไว้ก่อน แล้วติ๊กช่องนี้',
    goOn: 'ไปต่อ',
    newCodeHeading: 'เก็บรหัสกู้คืนชุดใหม่',
    newCodeLead: 'ชุดนี้มาแทนชุดที่คุณเพิ่งใช้ไป รหัสชุดอื่นของคุณยังใช้ได้ และเราแสดงให้ดูครั้งนี้ครั้งเดียว',
    newCodeCopyFailed: 'คัดลอกที่นี่ไม่ได้ เลือกรหัสแล้วคัดลอกเอง หรือดาวน์โหลด',
    newCodeSaved: 'ฉันเก็บรหัสนี้แล้ว',
    newCodeTickSaved: 'เก็บรหัสไว้ก่อน แล้วติ๊กช่องนี้',
    addEmailHeading: 'เพิ่มอีเมล',
    addEmailLead: 'บัญชีนี้ต้องมีอีเมลก่อนจึงจะเข้าใช้งานได้',
    addPhoneHeading: 'เพิ่มเบอร์โทรศัพท์',
    addPhoneLead: 'บัญชีนี้ต้องมีเบอร์โทรศัพท์ก่อนจึงจะเข้าใช้งานได้',
    codeSentEmail: (email) => `ถ้าใช้อีเมลนี้ได้ เราส่งรหัสไปที่ ${email} แล้ว`,
    codeSentPhone: (phone) => `ถ้าใช้เบอร์นี้ได้ เราส่งรหัสไปที่ ${phone} แล้ว`,
    emailHeld: 'บัญชีนี้มีอีเมลนี้อยู่แล้ว',
    phoneHeld: 'บัญชีนี้มีเบอร์นี้อยู่แล้ว',
    traitsHeading: 'ขอข้อมูลเพิ่มอีกนิด',
  },
};
