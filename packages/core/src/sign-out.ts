// What a page for `oauth2_logout_url` needs: the setting of what signing out of another
// application signs a person out of, the parts of its address, and its words.
import type { components } from './api.js';
import type { Language } from './messages.js';

/** What auth-engine asks the person about. */
export type LogoutRequest = components['schemas']['OAuth2LogoutRequest'];

/**
 * `everything`: the person is signed out of this site, and of the applications they entered with
 * this account in this browser. `application`: only of the application that asked, which ended its
 * own session already.
 */
export type SignOutMode = 'everything' | 'application';

/** One mode for every application, or one for some of them by their client id. */
export type SignOutSetting =
  | SignOutMode
  | {
      /** For the applications that are not named. `everything` when left out. */
      default?: SignOutMode | undefined;
      clients: Record<string, SignOutMode>;
    };

const isMode = (value: unknown): value is SignOutMode =>
  value === 'everything' || value === 'application';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const idOf = (prefix: string) => new RegExp(`^${prefix}_[A-Za-z0-9_-]+$`);
const clientIds = idOf('oac');
const challenges = idOf('ogc');

export function isSignOutSetting(value: unknown): value is SignOutSetting {
  if (isMode(value)) return true;
  if (!isRecord(value)) return false;
  const { default: fallback, clients, ...unknown } = value;
  return (
    Object.keys(unknown).length === 0 &&
    (fallback === undefined || isMode(fallback)) &&
    isRecord(clients) &&
    Object.entries(clients).every(([id, mode]) => clientIds.test(id) && isMode(mode))
  );
}

/** The mode for the Client that auth-engine names in a logout request, or for one that it does not. */
export function signOutModeOf(
  setting: SignOutSetting | undefined,
  clientId: string | undefined,
): SignOutMode {
  if (setting === undefined) return 'everything';
  if (typeof setting === 'string') return setting;
  const own =
    clientId !== undefined && Object.hasOwn(setting.clients, clientId)
      ? setting.clients[clientId]
      : undefined;
  return own ?? setting.default ?? 'everything';
}

/** Whether `?logout_challenge=` can name a request. A parameter given twice does not. */
export const isLogoutChallenge = (value: unknown): value is string =>
  typeof value === 'string' && challenges.test(value);

/** Of the `ui_locales` of a request, language tags in order of preference, the first we have. */
export function languageOfUiLocales(uiLocales: string | undefined): Language | undefined {
  for (const tag of uiLocales?.split(' ') ?? []) {
    const language = tag.split('-')[0]!.toLowerCase();
    if (language === 'en' || language === 'th') return language;
  }
  return undefined;
}

export interface SignOutMessages {
  /** The heading where there is nothing more particular to say. */
  signOut: string;
  everythingHeading: string;
  /** The line under it, with the name of the application that asked where it is known. */
  asked: (client: string | undefined) => string;
  /** `appName` is that of this site, where the application gave one. */
  everything: (appName: string | undefined) => string;
  accept: string;
  stay: string;
  applicationHeading: (client: string | undefined) => string;
  stillSignedIn: (appName: string | undefined) => string;
  /** Under the heading where no Session is known here. */
  goBackNow: string;
  backTo: (client: string | undefined) => string;
  signedOut: string;
  closePage: string;
  signInAgain: string;
  stillSignedInHeading: string;
  nothingToDo: string;
  continueTo: (appName: string | undefined) => string;
  over: string;
  overLead: string;
  /** Under the heading where the request could not be read. */
  unread: string;
  /** Under the heading where it cannot be told whether somebody is signed in. */
  cannotCheck: string;
  notAvailable: string;
}

export const signOutMessages: Record<Language, SignOutMessages> = {
  en: {
    signOut: 'Sign out',
    everythingHeading: 'Sign out everywhere?',
    asked: (client) => (client ? `You chose to sign out from ${client}` : 'You chose to sign out'),
    everything: (appName) =>
      `You will be signed out of ${appName ?? 'this site'}, and of the other sites you entered ` +
      'with this account in this browser',
    accept: 'Sign out',
    stay: 'Stay signed in',
    applicationHeading: (client) => `Signed out of ${client ?? 'the application'}`,
    stillSignedIn: (appName) => `You are still signed in to ${appName ?? 'this site'}`,
    goBackNow: 'You can go back now',
    backTo: (client) => (client ? `Back to ${client}` : 'Go back'),
    signedOut: 'Signed out',
    closePage: 'You can close this page',
    signInAgain: 'Sign in again',
    stillSignedInHeading: 'Still signed in',
    nothingToDo: 'There is nothing more to do on this page',
    continueTo: (appName) => `Go to ${appName ?? 'this site'}`,
    over: 'This request to sign out has expired or was already used',
    overLead: 'To sign out, start again from the application you came from',
    unread: 'We could not read the request to sign out',
    cannotCheck: 'We could not check whether you are signed in',
    notAvailable: 'Signing out is not available',
  },
  th: {
    signOut: 'ออกจากระบบ',
    everythingHeading: 'ออกจากระบบทั้งหมดไหม',
    asked: (client) => (client ? `คุณกดออกจากระบบมาจาก${client}` : 'คุณกดออกจากระบบ'),
    everything: (appName) => `คุณจะออกจาก${appName ?? 'เว็บนี้'} และจากเว็บอื่นที่เข้าด้วยบัญชีนี้ในเบราว์เซอร์นี้ด้วย`,
    accept: 'ออกจากระบบ',
    stay: 'อยู่ในระบบต่อ',
    applicationHeading: (client) => `ออกจาก${client ?? 'แอปนั้น'}แล้ว`,
    stillSignedIn: (appName) => `คุณยังอยู่ในระบบของ${appName ?? 'เว็บนี้'}`,
    goBackNow: 'กลับไปได้เลย',
    backTo: (client) => (client ? `กลับไปที่${client}` : 'กลับ'),
    signedOut: 'ออกจากระบบแล้ว',
    closePage: 'ปิดหน้านี้ได้เลย',
    signInAgain: 'เข้าสู่ระบบอีกครั้ง',
    stillSignedInHeading: 'ยังอยู่ในระบบ',
    nothingToDo: 'ไม่มีอะไรต้องทำในหน้านี้แล้ว',
    continueTo: (appName) => `ไปที่${appName ?? 'เว็บนี้'}`,
    over: 'คำขอออกจากระบบนี้หมดอายุแล้ว หรือถูกใช้ไปแล้ว',
    overLead: 'ถ้าจะออกจากระบบ ให้เริ่มใหม่จากแอปที่คุณมา',
    unread: 'อ่านคำขอออกจากระบบไม่ได้',
    cannotCheck: 'ตรวจไม่ได้ว่าคุณยังอยู่ในระบบหรือไม่',
    notAvailable: 'ขณะนี้ยังออกจากระบบไม่ได้',
  },
};
