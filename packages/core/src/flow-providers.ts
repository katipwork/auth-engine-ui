// The Sign-in Providers of a Browser Flow: what a button is named, and what is said of what came
// back from one.
import type { BrowserFlow } from './browser-flow.js';
import type { Language } from './messages.js';

export type FlowProvider = NonNullable<BrowserFlow['providers']>[number];

/**
 * What an application has a provider shown as, by the name of the provider. The order of the names
 * is that of the buttons.
 */
export type ProviderLooks = Record<
  string,
  { label?: string | undefined; icon?: string | undefined }
>;

/** The providers to draw a button for. */
export function providersOf({ methods, providers }: BrowserFlow): FlowProvider[] {
  return methods.some(({ method }) => method === 'provider') ? (providers ?? []) : [];
}

const known = { google: 'Google', github: 'GitHub' };

/**
 * The providers in the order of their buttons: those that the application names, in the order of
 * its names, then Google, GitHub and the others as auth-engine gives them.
 */
export function orderProviders(providers: FlowProvider[], looks: ProviderLooks): FlowProvider[] {
  const named = Object.keys(looks);
  const kinds: FlowProvider['kind'][] = ['google', 'github', 'oidc'];
  const place = ({ name, kind }: FlowProvider) =>
    named.includes(name) ? named.indexOf(name) : named.length + kinds.indexOf(kind);
  // A sort keeps the order of those that have one place.
  return [...providers].sort((one, other) => place(one) - place(other));
}

/** The name of a provider in the words of its button. */
export function providerLabel({ name, kind }: FlowProvider, looks: ProviderLooks): string {
  const given = Object.hasOwn(looks, name) ? looks[name]!.label : undefined;
  return given ?? (kind === 'oidc' ? name : known[kind]);
}

/** An `error` that only a provider brings and that has words of its own. */
type ProviderCode =
  | 'access_denied'
  | 'provider_unavailable'
  | 'provider_error'
  | 'link_required'
  | 'registration_closed';

export const flowProviderMessages: Record<
  Language,
  {
    signInWith: (label: string) => string;
    /** Of the same button where a person signs up. */
    signUpWith: (label: string) => string;
    /** Between the buttons of the providers and the other ways. */
    or: string;
    said: Record<ProviderCode, string>;
    /** Where those of `said` speak of another way, at the step `closed`, which has none. */
    saidAtClosed: Partial<Record<ProviderCode, string>>;
    /** For an account that may not sign in, where no password can have been wrong. */
    refused: string;
  }
> = {
  en: {
    signInWith: (label) => `Continue with ${label}`,
    signUpWith: (label) => `Continue with ${label}`,
    or: 'or',
    said: {
      access_denied: 'You did not continue there. Choose how you want to go on',
      provider_unavailable:
        'That service cannot be reached right now. Try again later, or choose another way',
      provider_error: 'That did not work. Try again, or choose another way',
      link_required:
        'This email has an account already. Sign in the way you did before. After that, this ' +
        'way can be linked to your account where the application offers it',
      registration_closed:
        'There is no account for this, and new accounts are not being taken here',
    },
    saidAtClosed: {
      access_denied: 'You did not continue there',
      provider_unavailable: 'That service cannot be reached right now',
      provider_error: 'That did not work',
    },
    refused: 'This account cannot be used to sign in',
  },
  th: {
    signInWith: (label) => `เข้าสู่ระบบด้วย ${label}`,
    signUpWith: (label) => `ดำเนินการต่อด้วย ${label}`,
    or: 'หรือ',
    said: {
      access_denied: 'คุณยังไม่ได้ดำเนินการต่อที่บริการนั้น เลือกวิธีที่ต้องการได้เลย',
      provider_unavailable: 'ติดต่อบริการนั้นไม่ได้ในขณะนี้ ลองใหม่ภายหลัง หรือใช้วิธีอื่น',
      provider_error: 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้วิธีอื่น',
      link_required: 'อีเมลนี้มีบัญชีอยู่แล้ว เข้าสู่ระบบด้วยวิธีที่เคยใช้ หลังจากนั้นจึงเชื่อมวิธีนี้กับบัญชีได้ ถ้าแอปมีให้',
      registration_closed: 'ยังไม่มีบัญชีสำหรับการเข้าใช้นี้ และตอนนี้ยังไม่เปิดรับสมัคร',
    },
    saidAtClosed: {
      access_denied: 'คุณยังไม่ได้ดำเนินการต่อที่บริการนั้น',
      provider_unavailable: 'ติดต่อบริการนั้นไม่ได้ในขณะนี้',
      provider_error: 'ทำรายการไม่สำเร็จ',
    },
    refused: 'ใช้บัญชีนี้เข้าสู่ระบบไม่ได้',
  },
};

export const isProviderCode = (code: string): code is ProviderCode =>
  Object.hasOwn(flowProviderMessages.en.said, code);

/**
 * The flow with the `error` of an account that a provider vouched for and that may not sign in
 * told apart from a wrong password, which auth-engine answers with the same code. It can only be
 * told where no password can have been typed: at signing up, and where none is offered. Elsewhere
 * the flow does not say which way was tried.
 */
export function asProviderSaid(flow: BrowserFlow): BrowserFlow {
  const { step, error, methods } = flow;
  const noPassword =
    step === 'sign_up' ||
    step === 'closed' ||
    (step === 'credentials' && !methods.some(({ method }) => method === 'password'));
  if (error?.code !== 'invalid_credentials' || !noPassword) return flow;
  return { ...flow, error: { ...error, code: 'account_refused' } };
}
