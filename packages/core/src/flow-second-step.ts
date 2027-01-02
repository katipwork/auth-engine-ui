// The steps of the second step of a Browser Flow: what was wrong, and which form to draw.
import { accountMessages } from './account-messages.js';
import type { BrowserFlow } from './browser-flow.js';
import { codeFlowError, flowCodeMessages, type FlowErrorWords } from './flow-codes.js';
import { messages, type Language } from './messages.js';
import { secondStepMessages } from './second-step-messages.js';

/** What the second step of a flow says beyond the words in `secondStepMessages`. */
export const flowSecondStepMessages: Record<
  Language,
  {
    /** A refused code at `second_factor`, of the app or of Recovery. */
    refused: string;
    /** The Enrolment is gone, and a new one is begun by signing in again. */
    enrolmentGone: string;
    tooManyIdentifiers: string;
  }
> = {
  en: {
    refused: 'That code was not accepted. Try again',
    enrolmentGone: 'This QR code has run out. Go back and sign in again for a new one',
    tooManyIdentifiers: 'This account cannot take another email address or phone number',
  },
  th: {
    refused: 'ใช้รหัสนี้ไม่ได้ ลองอีกครั้ง',
    enrolmentGone: 'QR นี้หมดอายุแล้ว กลับไปเข้าสู่ระบบใหม่เพื่อรับ QR ใหม่',
    tooManyIdentifiers: 'บัญชีนี้เพิ่มอีเมลหรือเบอร์โทรศัพท์อีกไม่ได้แล้ว',
  },
};

/**
 * What was wrong at a step of the second step, and under which field it is said. `address` is
 * the kind of the Identifier that the page asks for.
 */
export function secondStepFlowError(
  { error, kind, step, language, methods }: BrowserFlow,
  address?: 'email' | 'phone',
): FlowErrorWords | undefined {
  if (!error) return undefined;
  const otherWay = error.code === 'invalid_request' && error.field === 'method';
  // A way that was taken away while the page was open. The flow has the ways there are now.
  if (step === 'recovery_choice' && (otherWay || error.code === 'second_factor_disabled')) {
    return { message: secondStepMessages[language].choiceUnavailable };
  }
  // The form of an earlier step was posted, as by a second press without a script. The step that
  // is drawn is the truth then, and there is nothing to try again.
  if (otherWay) return undefined;
  const words = messages[language];
  const own = secondStepMessages[language];
  const here = flowSecondStepMessages[language];
  switch (error.code) {
    case 'invalid_credentials':
      return { message: here.refused };
    case 'invalid_code':
      return { field: 'code', message: step === 'enrolment' ? own.wrongCode : words.wrongCode };
    case 'rate_limited':
      // Another code asked for too soon as often as a wrong one typed too often.
      if (step === 'identifier_code' && error.retry_after_seconds !== undefined) {
        return { message: flowCodeMessages[language].wait(error.retry_after_seconds) };
      }
      break;
    case 'identifier_held':
      return address === 'phone'
        ? { field: 'phone', message: own.phoneHeld }
        : { field: 'email', message: own.emailHeld };
    case 'too_many_identifiers':
      return { message: here.tooManyIdentifiers };
    case 'second_factor_disabled':
      // At an Enrolment after a Recovery Code the person can still keep the app they had.
      if (step === 'enrolment' && methods.some(({ method }) => method === 'keep_second_factor')) {
        return { message: own.replaceUnavailable };
      }
      break;
    case 'no_enrolment':
      // In a settings flow nobody signs in again for a new one.
      return {
        message:
          kind === 'settings'
            ? accountMessages[language].errors.enrolmentGone
            : here.enrolmentGone,
      };
  }
  if (kind === 'settings' && step === 'enrolment' && error.code === 'second_factor_exists') {
    return { message: accountMessages[language].errors.secondFactorExists };
  }
  return codeFlowError(error, step, language);
}
