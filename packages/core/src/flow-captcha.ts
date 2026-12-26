// The ways of a Browser Flow that a Tenant guards with Cloudflare Turnstile, and the words for it.
import type { BrowserFlow } from './browser-flow.js';
import type { Language } from './messages.js';

/** The field that says a way is guarded. Turnstile's widget adds the input of this name itself. */
export const captchaField = 'cf-turnstile-response';

/** The field that a way has where its Tenant guards it with Turnstile. */
export const isGuarded = ({ fields }: BrowserFlow['methods'][number]): boolean =>
  fields.some(({ name }) => name === captchaField);

/** The flow as a page that cannot show the widget sees it: a guarded way cannot be posted. */
export const withoutGuarded = (flow: BrowserFlow): BrowserFlow => ({
  ...flow,
  methods: flow.methods.filter((method) => !isGuarded(method)),
});

export interface FlowCaptchaMessages {
  /** `captcha_required`: it was posted without a token. */
  required: string;
  /** `captcha_failed`: Cloudflare did not take the token. */
  failed: string;
  /** `captcha_unavailable`: Cloudflare could not be asked. */
  unavailable: string;
  /** The button was pressed and the token is not there yet. */
  waiting: string;
  /** The widget did not load, or gave up. */
  broken: string;
  /** In place of the button, where there is no script. */
  needsScript: string;
  /** The same in place of "Send again", beside a code that can be typed without one. */
  newCodeNeedsScript: string;
}

export const flowCaptchaMessages: Record<Language, FlowCaptchaMessages> = {
  en: {
    required: 'Wait for the check that you are not a robot, then try again',
    failed: 'The check that you are not a robot did not pass. Try again',
    unavailable: 'We could not check that you are not a robot. Wait a moment and try again',
    waiting: 'Checking that you are not a robot. It is sent as soon as that is done',
    broken: 'The check that you are not a robot did not load',
    needsScript: 'This needs JavaScript. Turn it on and load the page again',
    newCodeNeedsScript: 'Sending another code needs JavaScript',
  },
  th: {
    required: 'รอให้ตรวจสอบว่าคุณไม่ใช่บอตเสร็จก่อน แล้วลองใหม่',
    failed: 'ตรวจสอบว่าคุณไม่ใช่บอตไม่ผ่าน ลองใหม่อีกครั้ง',
    unavailable: 'ยังตรวจสอบว่าคุณไม่ใช่บอตไม่ได้ รอสักครู่แล้วลองใหม่',
    waiting: 'กำลังตรวจสอบว่าคุณไม่ใช่บอต จะส่งให้ทันทีเมื่อเสร็จ',
    broken: 'โหลดตัวตรวจสอบว่าคุณไม่ใช่บอตไม่สำเร็จ',
    needsScript: 'ขั้นตอนนี้ต้องใช้ JavaScript เปิดใช้งานแล้วโหลดหน้านี้ใหม่',
    newCodeNeedsScript: 'การส่งรหัสอีกครั้งต้องใช้ JavaScript',
  },
};

/** What a person is told of a check that did not go through, for the `code` of a flow's `error`. */
export function captchaFlowError(code: string, language: Language): string | undefined {
  const words = flowCaptchaMessages[language];
  switch (code) {
    case 'captcha_required':
      return words.required;
    case 'captcha_failed':
      return words.failed;
    case 'captcha_unavailable':
      return words.unavailable;
    // `captcha_secret_rejected` is of the Tenant's set-up, which the person can do nothing about.
    default:
      return undefined;
  }
}
