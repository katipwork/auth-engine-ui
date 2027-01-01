// The words that only the Browser Flows of a forgotten password and of an invitation have.
import { browserFlowErrorMessage, type BrowserFlowError } from './browser-flow.js';
import { captchaFlowError } from './flow-captcha.js';
import { messages, type Language } from './messages.js';
import { passwordResetMessages } from './password-reset-messages.js';

export interface PasswordFlowMessages {
  /** Under the screen of a sent link, which cannot know whether this asking sent one. */
  linkLimit: string;
  /** For an invitation, whose link only the person who sent it can replace. */
  invitationOverLead: string;
}

// auth-engine sends one link to an address in this time, and does not say so in the flow.
const minutes = 5;

export const passwordFlowMessages: Record<Language, PasswordFlowMessages> = {
  en: {
    linkLimit: `A link is sent to an address at most once every ${minutes} minutes`,
    invitationOverLead: 'It may have run out or been used. Ask whoever sent it to send another',
  },
  th: {
    linkLimit: `ขอลิงก์สำหรับอีเมลเดียวกันได้ทุก ${minutes} นาที`,
    invitationOverLead: 'ลิงก์อาจหมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่จากคนที่เชิญคุณ',
  },
};

/**
 * What was wrong the last time, at a step of a forgotten password or of an invitation.
 * `minPasswordLength` is that of the field of the flow.
 */
export function recoveryFlowErrorMessage(
  error: BrowserFlowError,
  language: Language,
  minPasswordLength: number,
): string {
  const words = messages[language];
  const captcha = captchaFlowError(error.code, language);
  if (captcha) return captcha;
  switch (error.code) {
    case 'identifier_not_found':
      return passwordResetMessages[language].unknownAddress;
    case 'password_too_short':
      return words.passwordTooShort(minPasswordLength);
    case 'password_too_long':
      return words.passwordTooLong;
    case 'password_breached':
      return words.passwordBreached;
    // A field of the form that was not sent.
    case 'invalid_request':
      if (error.field === 'email') return words.enterEmail;
      if (error.field === 'password') return words.enterPassword;
      return browserFlowErrorMessage(error, language);
    // The set-up of the Tenant, which the person can do nothing about.
    case 'smtp_sender_not_configured':
    case 'http_sender_not_configured':
    case 'captcha_secret_rejected':
      return passwordResetMessages[language].cannotSend;
    default:
      return browserFlowErrorMessage(error, language);
  }
}
