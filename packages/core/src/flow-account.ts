// The account page: which section of it a settings flow draws, what stands in its menu, and what
// it says of what was refused. Framework-free.
import { accountMessages } from './account-messages.js';
import { browserFlowErrorMessage, type BrowserFlow } from './browser-flow.js';
import { flowCodeMessages } from './flow-codes.js';
import { flowProviderMessages, isProviderCode } from './flow-providers.js';
import { messages, type Language } from './messages.js';
import { flowSecondStepMessages } from './flow-second-step.js';
import { secondStepMessages } from './second-step-messages.js';

export { accountMessages, type AccountMessages } from './account-messages.js';

/** A section of the account page, by the name its address has it. In the order of the menu. */
export const accountSections = [
  'details',
  'identifiers',
  'password',
  'second-factor',
  'providers',
  'devices',
  'applications',
] as const;
export type AccountSection = (typeof accountSections)[number];

type Way = BrowserFlow['methods'][number]['method'];
type Notice = NonNullable<BrowserFlow['notice']>;
export type Identifier = NonNullable<BrowserFlow['identifiers']>[number];

/** The section in which each way of the step `settings` is taken. */
export const sectionOfWay: Partial<Record<Way, AccountSection>> = {
  traits: 'details',
  change_password: 'password',
  set_password: 'password',
  add_second_factor: 'second-factor',
  new_recovery_codes: 'second-factor',
  remove_second_factor: 'second-factor',
  add_identifier: 'identifiers',
  make_primary: 'identifiers',
  remove_identifier: 'identifiers',
  link_provider: 'providers',
  remove_provider: 'providers',
  end_session: 'devices',
  end_all_sessions: 'devices',
  revoke_consent: 'applications',
};

/** The section in which what each `notice` names was done. */
export const sectionOfNotice: Record<Notice, AccountSection> = {
  saved: 'details',
  password_changed: 'password',
  password_set: 'password',
  second_factor_added: 'second-factor',
  second_factor_removed: 'second-factor',
  recovery_codes_regenerated: 'second-factor',
  identifier_added: 'identifiers',
  identifier_changed: 'identifiers',
  primary_identifier_changed: 'identifiers',
  identifier_removed: 'identifiers',
  session_ended: 'devices',
  consent_revoked: 'applications',
  provider_linked: 'providers',
  provider_removed: 'providers',
};

/** A form of its own in the section of the Identifiers: to add one, or to change one. */
export interface IdentifierForm {
  kind: Identifier['kind'];
  /** The Identifier that the new one takes the place of. Without it, the form adds. */
  replaces?: Identifier;
}

export interface AccountView {
  /** None for the menu. */
  section?: AccountSection;
  form?: IdentifierForm;
  /** What was refused, where this is the page that the person came back to. */
  error?: BrowserFlow['error'];
  /** What was done, in the same way. */
  notice?: Notice;
  /** What was typed into `form`. */
  typed?: string;
}

/** The kinds of Identifier that the way `add_identifier` takes. */
export const addableKinds = (flow: BrowserFlow): Identifier['kind'][] => {
  const way = flow.methods.find(({ method }) => method === 'add_identifier');
  return (['email', 'phone'] as const).filter((kind) =>
    way?.fields.some(({ name }) => name === kind),
  );
};

/** The form that changes the Identifier of this id, where the flow can take one. */
function changeForm(flow: BrowserFlow, id: string): IdentifierForm | undefined {
  const replaces = flow.identifiers?.find((one) => one.id === id && one.verified);
  return replaces && addableKinds(flow).includes(replaces.kind)
    ? { kind: replaces.kind, replaces }
    : undefined;
}

function askedForm(flow: BrowserFlow, asked: unknown): IdentifierForm | undefined {
  if (typeof asked !== 'string') return undefined;
  if (asked === 'email' || asked === 'phone') {
    return addableKinds(flow).includes(asked) ? { kind: asked } : undefined;
  }
  return changeForm(flow, asked);
}

/** The form that a refused `add_identifier` was posted with. */
function refusedForm(flow: BrowserFlow): Pick<AccountView, 'form' | 'typed'> {
  const { values } = flow;
  const kind =
    values['email'] !== undefined ? 'email' : values['phone'] !== undefined ? 'phone' : undefined;
  const replaces = values['replaces'];
  const form: IdentifierForm | undefined = replaces
    ? changeForm(flow, replaces)
    : kind && addableKinds(flow).includes(kind)
      ? { kind }
      : undefined;
  if (!form) return {};
  const typed = values[form.kind];
  return { form, ...(typed === undefined ? {} : { typed }) };
}

/**
 * What the account page draws at the step `settings`. `asked` is what its address says:
 * `section`, and `form` beside it. A section that the address names was chosen by a link since the
 * last answer, and is drawn as new. Without one the flow says where the person was, by `tried`
 * and else by `notice`, and else the menu is drawn.
 */
export function accountViewOf(
  flow: BrowserFlow,
  asked: { section?: unknown; form?: unknown },
): AccountView {
  if (asked.section === 'menu') return {};
  const named = accountSections.find((section) => section === asked.section);
  if (named) {
    const form = named === 'identifiers' ? askedForm(flow, asked.form) : undefined;
    return { section: named, ...(form ? { form } : {}) };
  }
  const { tried, notice, error } = flow;
  const of = tried && sectionOfWay[tried];
  if (of) {
    return {
      section: of,
      ...(error ? { error } : {}),
      ...(error && tried === 'add_identifier' ? refusedForm(flow) : {}),
    };
  }
  if (notice) return { section: sectionOfNotice[notice], notice };
  return error ? { error } : {};
}

/** The rows of the menu: those whose section has something to show, or a way to take. */
export function accountRowsOf(flow: BrowserFlow): AccountSection[] {
  const offered = (way: Way) => flow.methods.some(({ method }) => method === way);
  const has: Record<AccountSection, boolean> = {
    details: (flow.methods.find(({ method }) => method === 'traits')?.fields.length ?? 0) > 0,
    identifiers: Boolean(flow.identifiers?.length) || offered('add_identifier'),
    password:
      flow.password_set !== undefined || offered('change_password') || offered('set_password'),
    'second-factor': Boolean(flow.second_factor?.enrolled) || offered('add_second_factor'),
    providers: Boolean(flow.external_identities?.length) || offered('link_provider'),
    devices: Boolean(flow.sessions?.length),
    applications: Boolean(flow.consents?.length),
  };
  return accountSections.filter((section) => has[section]);
}

/** Where what was refused is said: under the field of this name, or without one over the forms. */
export interface AccountError {
  field?: 'current_password' | 'password' | 'email' | 'phone' | 'code' | 'recovery_code';
  message: string;
}

/**
 * What was wrong at a step of a settings flow, but for a Trait, which `settingsErrorOf` says.
 * Nothing where there is nothing to say.
 */
export function accountErrorOf(flow: BrowserFlow, minLength = 8): AccountError | undefined {
  const { error, language, step, tried } = flow;
  if (!error) return undefined;
  // The form of an earlier step was posted, as by a second press: the step that is drawn is the
  // truth then.
  if (error.code === 'invalid_request' && error.field === 'method') return undefined;
  const words = messages[language];
  const own = accountMessages[language].errors;
  const about = (['current_password', 'password', 'email', 'phone'] as const).find(
    (field) => field === error.field,
  );
  const said = (message: string, field: AccountError['field'] = about): AccountError => ({
    ...(field ? { field } : {}),
    message,
  });
  // A wrong proof, under the field it was typed in.
  if (step === 'reauthentication' && error.code === 'invalid_credentials') {
    if (tried === 'password') return said(own.wrongPassword, 'password');
    if (tried === 'provider') return said(own.otherAccount);
    // A code of an app and a Recovery Code were not sent, and cannot be asked for anew.
    if (tried === 'totp') return said(secondStepMessages[language].wrongCode, 'code');
    if (tried === 'recovery_code') {
      return said(flowSecondStepMessages[language].refused, 'recovery_code');
    }
    return said(words.wrongCode, 'code');
  }
  if (step === 'reauthentication_code') {
    if (error.code === 'invalid_credentials' || error.code === 'invalid_code') {
      return said(words.wrongCode, 'code');
    }
    if (error.code === 'rate_limited' && error.retry_after_seconds !== undefined) {
      return said(flowCodeMessages[language].wait(error.retry_after_seconds));
    }
  }
  switch (error.code) {
    case 'wrong_current_password':
      return said(own.wrongCurrentPassword, 'current_password');
    case 'password_too_short':
      return said(words.passwordTooShort(minLength), 'password');
    case 'password_too_long':
      return said(words.passwordTooLong, 'password');
    case 'password_breached':
      return said(words.passwordBreached, 'password');
    case 'password_changed':
      return said(own.passwordChanged);
    case 'no_password':
      return said(own.noPassword);
    case 'user_has_password':
      return said(own.userHasPassword);
    case 'no_email_identifier':
      return said(accountMessages[language].needsEmail);
    case 'second_factor_not_found':
      return said(own.secondFactorGone);
    case 'second_factor_required':
      return said(own.secondFactorRequired);
    case 'second_factor_disabled':
      return said(own.secondFactorDisabled);
    case 'second_factor_exists':
      return said(own.secondFactorExists);
    case 'invalid_email':
      return said(words.enterEmail);
    case 'invalid_phone':
      return said(words.invalidPhone);
    case 'phone_not_allowed':
      return said(words.phoneNotAllowed);
    case 'identifier_held':
      return said(about === 'phone' ? own.identifierHeldPhone : own.identifierHeldEmail);
    case 'too_many_identifiers':
      return said(own.tooManyIdentifiers);
    case 'identifier_not_found':
      return said(own.identifierGone);
    case 'identifier_not_verified':
      return said(own.identifierNotVerified);
    case 'identifier_is_primary':
      return said(own.identifierIsPrimary);
    case 'identifier_required':
      return said(own.identifierRequired);
    case 'last_sign_in_method':
      return said(own.lastSignInMethod);
    case 'sms_limit_reached':
      return said(words.smsLimit(error.retry_after_seconds));
    case 'external_identity_in_use':
      return said(own.identityInUse);
    case 'provider_already_linked':
      return said(own.alreadyLinked);
    case 'external_identity_not_found':
      return said(own.identityGone);
    case 'session_not_found':
      return said(own.sessionGone);
    case 'consent_not_found':
      return said(own.consentGone);
    case 'proof_not_accepted':
      return said(own.proofNotAccepted);
    case 'code_sign_in_disabled':
    case 'smtp_sender_not_configured':
    case 'http_sender_not_configured':
      return said(step === 'reauthentication' ? own.codeNotSent : words.notAvailable);
    case 'access_denied':
      return said(own.providerRefused);
  }
  if (isProviderCode(error.code)) return said(flowProviderMessages[language].said[error.code]);
  // `messages.notAvailable` is of signing in, and is not said here.
  if (
    [
      'sender_not_configured',
      'identifier_kind_not_enabled',
      'provider_rejected_client',
      'provider_not_found',
      'public_url_not_configured',
    ].includes(error.code)
  ) {
    return said(accountMessages[language].notAvailable);
  }
  return said(browserFlowErrorMessage(error, language));
}

// Told apart from their names only, which is enough to say which of one's own devices it is.
// The first that matches is it: most browsers name others beside themselves.
const browsers: [RegExp, string][] = [
  [/\bLine\//, 'LINE'],
  [/\b(FBAN|FBAV)\//, 'Facebook'],
  [/\bInstagram\b/, 'Instagram'],
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\b(OPR|OPiOS)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(Chrome|HeadlessChrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+ .*Safari\/|\bMobile\/\w+ Safari\//, 'Safari'],
];
const systems: [RegExp, string][] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'Mac'],
  [/\bLinux\b/, 'Linux'],
];

/**
 * The name of a device from its `user_agent`: its browser and its system, or the text itself
 * where either cannot be read.
 */
export function deviceOf(userAgent: string, language: Language): string {
  const of = (table: [RegExp, string][]) => table.find(([pattern]) => pattern.test(userAgent))?.[1];
  const browser = of(browsers);
  const system = of(systems);
  if (browser && system) return accountMessages[language].device(browser, system);
  return userAgent || accountMessages[language].unknownDevice;
}

/** A date in the language of the flow, in the time zone of the server. */
export const dateOf = (when: string, language: Language, timeZone?: string): string =>
  new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    // Without one, that of the server.
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(when));

/** When something was last used: how long ago within a day, and else the date. */
export function lastUsedOf(
  when: string,
  language: Language,
  now = Date.now(),
  timeZone?: string,
): string {
  const own = accountMessages[language];
  const minutes = Math.floor((now - Date.parse(when)) / 60_000);
  if (minutes < 1) return own.usedJustNow;
  if (minutes >= 24 * 60) return own.lastUsed(dateOf(when, language, timeZone));
  const ago = new Intl.RelativeTimeFormat(language, { numeric: 'always' });
  return own.lastUsed(
    minutes < 60 ? ago.format(-minutes, 'minute') : ago.format(-Math.floor(minutes / 60), 'hour'),
  );
}

/** What an application may see, as one line. A scope without words is shown by its name. */
export function accessOf(scopes: string[], language: Language): string {
  const own = accountMessages[language];
  const known: Record<string, string> = own.scopes;
  const what = scopes.map((scope) => (Object.hasOwn(known, scope) ? known[scope]! : scope));
  return own.access(new Intl.ListFormat(language, { type: 'conjunction' }).format(what));
}
