// The ways of a Browser Flow that send a code, and the steps that follow them. Nothing here
// says what kind of flow it is.
import {
  browserFlowErrorMessage,
  type BrowserFlow,
  type BrowserFlowError,
} from './browser-flow.js';
import { captchaFlowError, isGuarded } from './flow-captcha.js';
import { duration } from './code-messages.js';
import { flowProviderMessages, isProviderCode } from './flow-providers.js';
import { messages, type Language } from './messages.js';
import { secondStepMessages } from './second-step-messages.js';

/** A way of the step `credentials` that a page draws a form for. */
export type FlowWay = 'password' | 'email_code' | 'phone_code';

/** The ways that can be drawn, in the order a page offers them. */
export function flowWays(flow: BrowserFlow): FlowWay[] {
  return (['password', 'email_code', 'phone_code'] as const).filter((way) =>
    flow.methods.some((method) => method.method === way),
  );
}

/** The way that an answer is about. The flow does not say it, so it is read from the rest. */
function triedWay(flow: BrowserFlow): FlowWay | undefined {
  const { error, values, client, notice } = flow;
  if (values['phone'] !== undefined || error?.field === 'phone') return 'phone_code';
  // Only a way that is guarded is answered with a `captcha_*`, and the flow says which are.
  if (error?.code.startsWith('captcha_')) {
    return flowWays(flow).find((way) =>
      flow.methods.some((method) => method.method === way && isGuarded(method)),
    );
  }
  switch (error?.code) {
    case undefined:
      // An address given back with nothing wrong is that of a code that was left, unless the
      // flow came with it: from a login request, or after a password was set.
      return values['email'] !== undefined && !client && !notice ? 'email_code' : undefined;
    case 'sms_limit_reached':
      return 'phone_code';
    case 'invalid_email':
    case 'code_sign_in_disabled':
    case 'smtp_sender_not_configured':
    case 'http_sender_not_configured':
      return 'email_code';
    default:
      // A wrong password, and also a wait, which a code by email can be answered with too.
      return 'password';
  }
}

/**
 * The form to draw at `credentials`, and what was wrong where it is to be said there. `asked` is
 * the way that the person chose since the answer, whose form is shown as new.
 */
export function flowWayOf(
  flow: BrowserFlow,
  asked: unknown,
): { way: FlowWay | undefined; error: BrowserFlowError | undefined } {
  const ways = flowWays(flow);
  const chosen = ways.find((way) => way === asked);
  if (chosen) return { way: chosen, error: undefined };
  const tried = triedWay(flow);
  return { way: ways.find((way) => way === tried) ?? ways[0], error: flow.error };
}

/** What a step of a code or a link says beyond the words of the pages of today. */
export const flowCodeMessages: Record<
  Language,
  {
    /** Under where the code was sent, for a message that has a link too. */
    hasLink: string;
    /** At a link that can be used no more. The way on is to sign in again. */
    brokenLink: string;
    /** At the link of a message, in a browser where somebody is signed in. */
    signedInAlready: string;
    /**
     * A wait at the step of a code. It is another code asked for too soon as often as a wrong one
     * typed too often, so it speaks of neither.
     */
    wait: (seconds: number) => string;
  }
> = {
  en: {
    hasLink: 'You can also open the link in the email',
    brokenLink: 'This link can no longer be used. Go back and sign in again',
    signedInAlready:
      'This browser is signed in already. Continuing switches to the account of this link',
    wait: (seconds) => `Not yet. You can try again in ${duration.en(seconds)}`,
  },
  th: {
    hasLink: 'หรือเปิดลิงก์ในอีเมลก็ได้',
    brokenLink: 'ลิงก์นี้ใช้ไม่ได้แล้ว กลับไปเข้าสู่ระบบใหม่อีกครั้ง',
    signedInAlready: 'เบราว์เซอร์นี้เข้าสู่ระบบอยู่แล้ว ถ้ากดต่อจะเปลี่ยนไปใช้บัญชีของลิงก์นี้',
    wait: (seconds) => `ต้องรอก่อน ลองใหม่ได้ในอีก ${duration.th(seconds)}`,
  },
};

/** Where the words for what was wrong stand: under a field, or above the form. */
export interface FlowErrorWords {
  field?: 'email' | 'phone' | 'code';
  message: string;
}

export function codeFlowError(
  error: BrowserFlowError,
  step: BrowserFlow['step'],
  language: Language,
): FlowErrorWords {
  const words = messages[language];
  const captcha = captchaFlowError(error.code, language);
  if (captcha) return { message: captcha };
  if (isProviderCode(error.code)) {
    const { said, saidAtClosed } = flowProviderMessages[language];
    const closed = step === 'closed' ? saidAtClosed[error.code] : undefined;
    return { message: closed ?? said[error.code] };
  }
  switch (error.code) {
    case 'account_refused':
      return { message: flowProviderMessages[language].refused };
    case 'invalid_credentials':
    case 'invalid_code':
      if (step === 'code') return { field: 'code', message: words.wrongCode };
      if (step === 'link') return { message: flowCodeMessages[language].brokenLink };
      break;
    case 'rate_limited':
      if (step === 'code' && error.retry_after_seconds !== undefined) {
        return { message: flowCodeMessages[language].wait(error.retry_after_seconds) };
      }
      break;
    case 'invalid_email':
      return { field: 'email', message: words.enterEmail };
    case 'invalid_phone':
      return { field: 'phone', message: words.invalidPhone };
    case 'phone_not_allowed':
      return { field: 'phone', message: words.phoneNotAllowed };
    case 'sms_limit_reached':
      return { message: words.smsLimit(error.retry_after_seconds) };
    case 'sign_in_over':
      return { message: secondStepMessages[language].ended };
    // The Tenant's set-up, which the person can do nothing about.
    case 'second_factor_disabled':
    case 'code_sign_in_disabled':
    case 'identifier_kind_not_enabled':
    case 'smtp_sender_not_configured':
    case 'http_sender_not_configured':
    case 'captcha_secret_rejected':
    case 'provider_rejected_client':
    case 'provider_not_found':
    case 'public_url_not_configured':
      return { message: words.notAvailable };
  }
  return { message: browserFlowErrorMessage(error, language) };
}

/** Whether an error is one that a person can cause, and so of no interest to a log. */
export const isPersonsError = ({ code }: BrowserFlowError): boolean =>
  [
    'invalid_credentials',
    'invalid_code',
    'invalid_email',
    'invalid_phone',
    'phone_not_allowed',
    'rate_limited',
    'sms_limit_reached',
    'sign_in_over',
    'identifier_held',
    'too_many_identifiers',
    'no_enrolment',
    'identifier_taken',
    'password_required',
    'password_too_short',
    'password_too_long',
    'password_breached',
    'captcha_required',
    'captcha_failed',
    'access_denied',
    'link_required',
    'registration_closed',
    'account_refused',
  ].includes(code);
