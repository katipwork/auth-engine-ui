// What a page needs to draw a Browser Flow. auth-engine keeps the state of the flow and the
// browser posts the forms to it: nothing here posts, and nothing here keeps anything.
import type { components } from './api.js';
import { messages, type Language } from './messages.js';

/** A flow as auth-engine shows it to the browser that has it. */
export type BrowserFlow = components['schemas']['BrowserFlow'];
export type BrowserFlowError = components['schemas']['BrowserFlowError'];

// Ids go into the path of a request, where ".." would name another one.
const idOf = (prefix: string) => new RegExp(`^${prefix}_[A-Za-z0-9_-]+$`);
const tenantIds = idOf('tnt');
const flowIds = idOf('flw');

export const isTenantId = (value: string): boolean => tenantIds.test(value);
/** Whether `?flow=` can name a flow. A parameter given twice does not. */
export const isFlowId = (value: unknown): value is string =>
  typeof value === 'string' && flowIds.test(value);

export const flowCookieName = (tenantId: string): string => `__Host-auth_engine_flow_${tenantId}`;
export const sessionCookieName = '__Host-auth_engine_session';

/**
 * Of a `Cookie` header, the cookies of the flows of this Tenant and of the Session, written as the
 * browser sent them. Every other cookie of the host is the application's own business.
 */
export function browserFlowCookies(header: string | null, tenantId: string): string {
  const names = [flowCookieName(tenantId), sessionCookieName];
  return (header ?? '')
    .split(';')
    .map((piece) => piece.trim())
    .filter((piece) => names.some((name) => piece.startsWith(`${name}=`)))
    .join('; ');
}

export interface BeginFlow {
  /** The origin at which a browser reaches auth-engine. Empty for the host of the page. */
  browserUrl?: string | undefined;
  tenantId: string;
  /** Where the person goes once signed in: one of the Tenant's `allowed_urls`, in full. */
  returnTo?: string | undefined;
  /** That of the page and of the messages of the flow. Without it, the Tenant's default. */
  language?: Language | undefined;
}

/** The address that the browser is sent to, to begin a sign-in. */
export const beginSignInUrl = (flow: BeginFlow): string => beginUrl('sign-in', flow);

/** The address that the browser is sent to, to sign up. */
export const beginSignUpUrl = (flow: BeginFlow): string => beginUrl('sign-up', flow);

/** The address that the browser is sent to, to replace a forgotten password. */
export const beginPasswordResetUrl = (flow: BeginFlow): string => beginUrl('password-reset', flow);

/**
 * The address that the browser is sent to, to change one's own Traits. The person stays on the
 * page, so there is no address to go back to.
 */
export const beginSettingsUrl = (flow: Omit<BeginFlow, 'returnTo'>): string =>
  beginUrl('settings', flow);

function beginUrl(what: string, { browserUrl, tenantId, returnTo, language }: BeginFlow): string {
  const written = Object.entries({ return_to: returnTo, language })
    .flatMap(([name, value]) =>
      value === undefined ? [] : [`${name}=${encodeURIComponent(value)}`],
    )
    .join('&');
  const path = `/v1/tenants/${encodeURIComponent(tenantId)}/browser/${what}`;
  return `${browserUrl?.replace(/\/+$/, '') ?? ''}${path}${written ? `?${written}` : ''}`;
}

/** The words that only pages of Browser Flows have. */
export interface BrowserFlowMessages {
  /** The flow is unknown, over, or not this browser's. */
  over: string;
  startAgain: string;
  tryAgain: string;
  /** A wait whose length is not known. */
  waitAWhile: string;
  /** Anything that has no words of its own. */
  failed: string;
  /** The heading of the page for errors. */
  errorHeading: string;
  errorLead: string;
  redirectNotAllowed: string;
  /** On the page for errors, where somebody is, or may be, signed in: a flow that is over. */
  openAgain: string;
  /** The same, of an address that is not allowed. */
  redirectNotAllowedHere: string;
  loginChallengeGone: string;
}

export const browserFlowMessages: Record<Language, BrowserFlowMessages> = {
  en: {
    over: 'This page has expired. Start again',
    startAgain: 'Start again',
    tryAgain: 'Try again',
    waitAWhile: 'Too many tries. Wait a little and try again',
    failed: 'That did not work. Try again',
    errorHeading: 'Something went wrong',
    errorLead: 'You are not signed in yet',
    redirectNotAllowed: 'We cannot send you back to that address after signing in',
    openAgain: 'This page has expired. Open it again from where you came',
    redirectNotAllowedHere: 'We cannot send you back to that address',
    loginChallengeGone:
      'The request to sign in has expired. Go back to the application you came from and try again',
  },
  th: {
    over: 'หน้านี้หมดอายุแล้ว กรุณาเริ่มใหม่',
    startAgain: 'เริ่มใหม่',
    tryAgain: 'ลองอีกครั้ง',
    waitAWhile: 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่',
    failed: 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง',
    errorHeading: 'เกิดข้อผิดพลาด',
    errorLead: 'คุณยังไม่ได้เข้าสู่ระบบ',
    redirectNotAllowed: 'ไม่สามารถพาคุณกลับไปยังที่อยู่นั้นหลังเข้าสู่ระบบได้',
    openAgain: 'หน้านี้หมดอายุแล้ว กรุณาเปิดใหม่จากที่ที่คุณมา',
    redirectNotAllowedHere: 'ไม่สามารถพาคุณกลับไปยังที่อยู่นั้นได้',
    loginChallengeGone: 'คำขอเข้าสู่ระบบหมดอายุแล้ว กลับไปที่แอปที่คุณมาแล้วลองใหม่',
  },
};

/** What was wrong the last time, in the words of the page. */
export function browserFlowErrorMessage(error: BrowserFlowError, language: Language): string {
  switch (error.code) {
    case 'invalid_credentials':
      return messages[language].wrongCredentials;
    case 'rate_limited':
      return error.retry_after_seconds === undefined
        ? browserFlowMessages[language].waitAWhile
        : messages[language].wait(error.retry_after_seconds);
    default:
      return browserFlowMessages[language].failed;
  }
}

/**
 * What the page for `browser_error_url` says, for the `error` of its query. With `signedIn`, for
 * somebody who is, or may be, signed in, to whom nothing is said of signing in.
 */
export function errorPageMessage(
  code: unknown,
  language: Language,
  { signedIn = false }: { signedIn?: boolean } = {},
): string {
  const words = browserFlowMessages[language];
  switch (code) {
    case 'flow_not_found':
      return signedIn ? words.openAgain : words.over;
    case 'redirect_url_not_allowed':
      return signedIn ? words.redirectNotAllowedHere : words.redirectNotAllowed;
    case 'login_challenge_not_found':
      return words.loginChallengeGone;
    case 'rate_limited':
      return words.waitAWhile;
    default:
      return words.failed;
  }
}
