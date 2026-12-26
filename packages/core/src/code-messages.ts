/** The words of signing in with a code and with a link. */
export interface CodeMessages {
  useCode: string;
  usePhone: string;
  usePassword: string;
  useEmail: string;
  askCodeHeading: string;
  askCodeLead: string;
  phoneHeading: string;
  phoneLead: string;
  sendCode: string;
  phone: string;
  phoneHintCountry: string;
  phoneHint: string;
  invalidPhone: string;
  phoneNotAllowed: string;
  smsLimit: (seconds?: number) => string;
  codeHeading: string;
  codeSentEmail: (email: string) => string;
  codeSentPhone: (phone: string) => string;
  code: string;
  enterCode: string;
  confirmCode: string;
  wrongCode: string;
  sendAgain: string;
  sendAgainIn: (seconds: number) => string;
  otherEmail: string;
  otherPhone: string;
  linkHeading: string;
  linkLead: string;
  brokenLink: string;
  /** For a link that failed where no new code is offered. */
  deadLink: string;
  askAgain: string;
  backToSignIn: string;
}

// In whole seconds, minutes or hours, rounded up, so that nobody is told to try too soon.
const time = (seconds: number) =>
  seconds < 60
    ? ([seconds, 'second', 'วินาที'] as const)
    : seconds < 3600
      ? ([Math.ceil(seconds / 60), 'minute', 'นาที'] as const)
      : ([Math.ceil(seconds / 3600), 'hour', 'ชั่วโมง'] as const);

const english = (seconds: number) => {
  const [count, unit] = time(seconds);
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
};

const thai = (seconds: number) => {
  const [count, , unit] = time(seconds);
  return `${count} ${unit}`;
};

/** A wait in words: "90 seconds" is "2 minutes". */
export const duration = { en: english, th: thai };

export const codeMessages: { en: CodeMessages; th: CodeMessages } = {
  en: {
    useCode: 'Get a code by email instead',
    usePhone: 'Use a phone number instead',
    usePassword: 'Use a password instead',
    useEmail: 'Use email instead',
    askCodeHeading: 'Get a code by email',
    askCodeLead: 'We will send a 6-digit code. No password needed',
    phoneHeading: 'Sign in with your phone',
    phoneLead: 'We will send a 6-digit code by SMS',
    sendCode: 'Send code',
    phone: 'Phone number',
    phoneHintCountry: 'For a number in another country, start with + and the country code',
    phoneHint: 'Start with + and the country code, such as +66812345678',
    invalidPhone: 'That number is not right. Check it and try again',
    phoneNotAllowed: 'We cannot send a code to this number',
    smsLimit: (seconds) =>
      seconds === undefined
        ? 'We cannot send an SMS right now. Try again later'
        : `We cannot send an SMS right now. You can try again in ${english(seconds)}`,
    codeHeading: 'Enter the 6-digit code',
    codeSentEmail: (email) => `If an account uses this address, we sent a code to ${email}`,
    codeSentPhone: (phone) => `If an account uses this number, we sent a code to ${phone}`,
    code: '6-digit code',
    enterCode: 'Enter the 6 digits of the code',
    confirmCode: 'Confirm',
    wrongCode: 'That code does not work. Check the latest one you received, or ask for a new one',
    sendAgain: 'Send again',
    sendAgainIn: (seconds) =>
      `You can send again in ${seconds === 60 ? '60 seconds' : english(seconds)}`,
    otherEmail: 'Use another email',
    otherPhone: 'Use another number',
    linkHeading: 'Continue signing in',
    linkLead:
      'Press the button to sign in with the link from your email. If you did not ask for it, close this page',
    brokenLink: 'This link no longer works. Ask for a new code to sign in',
    deadLink: 'This link no longer works',
    askAgain: 'Ask for a new code',
    backToSignIn: 'Back to sign in',
  },
  th: {
    useCode: 'รับรหัสทางอีเมลแทน',
    usePhone: 'ใช้เบอร์โทรศัพท์แทน',
    usePassword: 'ใช้รหัสผ่านแทน',
    useEmail: 'ใช้อีเมลแทน',
    askCodeHeading: 'รับรหัสทางอีเมล',
    askCodeLead: 'เราจะส่งรหัส 6 หลักไปให้ ไม่ต้องใช้รหัสผ่าน',
    phoneHeading: 'เข้าสู่ระบบด้วยเบอร์โทร',
    phoneLead: 'เราจะส่งรหัส 6 หลักไปทาง SMS',
    sendCode: 'ส่งรหัส',
    phone: 'เบอร์โทรศัพท์',
    phoneHintCountry: 'เบอร์ต่างประเทศ ให้ขึ้นต้นด้วย + และรหัสประเทศ',
    phoneHint: 'ขึ้นต้นด้วย + และรหัสประเทศ เช่น +66812345678',
    invalidPhone: 'เบอร์นี้ไม่ถูกต้อง ลองตรวจดูอีกครั้ง',
    phoneNotAllowed: 'ส่งรหัสไปที่เบอร์นี้ไม่ได้',
    smsLimit: (seconds) =>
      seconds === undefined
        ? 'ขณะนี้ส่ง SMS ไม่ได้ ลองใหม่ภายหลัง'
        : `ขณะนี้ส่ง SMS ไม่ได้ ลองใหม่ได้ในอีก ${thai(seconds)}`,
    codeHeading: 'กรอกรหัส 6 หลัก',
    codeSentEmail: (email) => `ถ้ามีบัญชีที่ใช้อีเมลนี้ เราส่งรหัสไปที่ ${email} แล้ว`,
    codeSentPhone: (phone) => `ถ้ามีบัญชีที่ใช้เบอร์นี้ เราส่งรหัสไปที่ ${phone} แล้ว`,
    code: 'รหัส 6 หลัก',
    enterCode: 'กรอกรหัสให้ครบ 6 หลัก',
    confirmCode: 'ยืนยัน',
    wrongCode: 'รหัสนี้ใช้ไม่ได้ ลองดูรหัสล่าสุดที่ได้รับ หรือขอรหัสใหม่',
    sendAgain: 'ส่งรหัสอีกครั้ง',
    sendAgainIn: (seconds) => `ส่งรหัสอีกครั้งได้ในอีก ${seconds === 60 ? '60 วินาที' : thai(seconds)}`,
    otherEmail: 'ใช้อีเมลอื่น',
    otherPhone: 'ใช้เบอร์อื่น',
    linkHeading: 'เข้าสู่ระบบต่อ',
    linkLead: 'กดปุ่มเพื่อเข้าสู่ระบบด้วยลิงก์จากอีเมล ถ้าคุณไม่ได้ขอลิงก์นี้ ปิดหน้านี้ได้เลย',
    brokenLink: 'ลิงก์นี้ใช้ไม่ได้แล้ว ขอรหัสใหม่เพื่อเข้าสู่ระบบ',
    deadLink: 'ลิงก์นี้ใช้ไม่ได้แล้ว',
    askAgain: 'ขอรหัสใหม่',
    backToSignIn: 'กลับไปหน้าเข้าสู่ระบบ',
  },
};
