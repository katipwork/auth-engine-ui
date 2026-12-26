// What a page for `oauth2_consent_url` needs: the parts of its address, the addresses of the
// account that it shows, and its words.
import type { components } from './api.js';
import type { Language } from './messages.js';

/** What an application asks for. */
export type ConsentRequest = components['schemas']['OAuth2ConsentRequest'];
/** Of the User who is asking, what the page reads. */
export type OwnUser = Pick<components['schemas']['OwnUser'], 'id' | 'identifiers'>;

const challenges = /^occ_[A-Za-z0-9_-]+$/;

/** Whether `?consent_challenge=` can name a request. A parameter given twice does not. */
export const isConsentChallenge = (value: unknown): value is string =>
  typeof value === 'string' && challenges.test(value);

/** The verified address of each kind that an application is given: the primary one first. */
export function addressesOf(identifiers: OwnUser['identifiers']) {
  const of = (kind: 'email' | 'phone') => {
    const mine = identifiers.filter((one) => one.kind === kind && one.verified);
    return (mine.find((one) => one.primary) ?? mine[0])?.value;
  };
  const email = of('email');
  const phone = of('phone');
  return { ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
}

export interface ConsentMessages {
  heading: (client: string) => string;
  /** Under the heading, with an address or a number of the account. */
  signedInAs: (name: string) => string;
  /** Under the heading, for an account with no verified address and no number. */
  signedIn: string;
  /** The line of each scope that has words. Any other is shown by its name. */
  scopes: Record<'openid' | 'email' | 'phone' | 'offline_access', string>;
  /** Under the line of `openid`. `appName` is that of this site. */
  accountId: (appName: string | undefined) => string;
  remember: string;
  allow: string;
  deny: string;
  /** The heading where there is no request to show. */
  noRequest: string;
  over: string;
  overLead: string;
  /** Under the heading where the request could not be read. */
  unread: string;
  /** Under the heading where this browser has no Session. */
  notSignedIn: string;
  signInFirst: (client: string) => string;
  /** Under the heading where the Session is that of another person than the request is of. */
  otherAccount: string;
  otherAccountAgain: (client: string) => string;
  /** Under the heading where it cannot be told who is signed in. */
  cannotCheck: string;
  /** Under the heading where a remembered answer could not be given again. */
  notGranted: string;
  notAvailable: string;
}

export const consentMessages: Record<Language, ConsentMessages> = {
  en: {
    heading: (client) => `${client} wants to use your account`,
    signedInAs: (name) => `Signed in as ${name}`,
    signedIn: 'You are signed in',
    scopes: {
      openid: 'Know who you are',
      email: 'See your email address',
      phone: 'See your phone number',
      offline_access: 'Keep this access while you are away',
    },
    accountId: (appName) => `Your account id at ${appName ?? 'this site'}`,
    remember: 'Remember this, do not ask again',
    allow: 'Allow',
    deny: 'Do not allow',
    noRequest: 'Use of your account',
    over: 'This request to use your account has expired or was already used',
    overLead: 'Start again from the application you came from',
    unread: 'We could not read what the application asks for',
    notSignedIn: 'You are not signed in here',
    signInFirst: (client) => `Sign in first, then start again from ${client}`,
    otherAccount: 'You are signed in with another account',
    otherAccountAgain: (client) =>
      `This request is for a different account. Start again from ${client}`,
    cannotCheck: 'We could not check who is signed in',
    notGranted: 'We could not give access',
    notAvailable: 'Giving access is not available',
  },
  th: {
    heading: (client) => `${client}ขอใช้บัญชีของคุณ`,
    signedInAs: (name) => `ล็อกอินอยู่เป็น ${name}`,
    signedIn: 'คุณล็อกอินอยู่',
    scopes: {
      openid: 'รู้ว่าคุณเป็นใคร',
      email: 'ดูอีเมลของคุณ',
      phone: 'ดูเบอร์โทรของคุณ',
      offline_access: 'ใช้สิทธิ์นี้ต่อได้แม้คุณไม่ได้เปิดเว็บอยู่',
    },
    accountId: (appName) => `รหัสบัญชีของคุณที่${appName ?? 'เว็บนี้'}`,
    remember: 'จำไว้ ไม่ต้องถามอีก',
    allow: 'อนุญาต',
    deny: 'ไม่อนุญาต',
    noRequest: 'การใช้บัญชีของคุณ',
    over: 'คำขอใช้บัญชีนี้หมดอายุแล้ว หรือถูกใช้ไปแล้ว',
    overLead: 'ให้เริ่มใหม่จากแอปที่คุณมา',
    unread: 'อ่านคำขอของแอปไม่ได้',
    notSignedIn: 'คุณยังไม่ได้เข้าสู่ระบบที่นี่',
    signInFirst: (client) => `เข้าสู่ระบบก่อน แล้วเริ่มใหม่จาก${client}`,
    otherAccount: 'คุณเข้าสู่ระบบด้วยบัญชีอื่นอยู่',
    otherAccountAgain: (client) => `คำขอนี้เป็นของอีกบัญชีหนึ่ง ให้เริ่มใหม่จาก${client}`,
    cannotCheck: 'ตรวจไม่ได้ว่าใครเข้าสู่ระบบอยู่',
    notGranted: 'ยังให้สิทธิ์ไม่ได้',
    notAvailable: 'ขณะนี้ยังให้สิทธิ์ไม่ได้',
  },
};
