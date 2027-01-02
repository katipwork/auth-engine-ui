import {
  isPhoneCountry,
  isSignOutSetting,
  isTenantId,
  type Language,
  type ProviderLooks,
  type SignOutSetting,
  type TraitWords,
} from '@katipwork/auth-engine-core';

export interface AuthEngineOptions {
  /** The address of auth-engine, as this server reaches it. */
  url: string | undefined;
  /** The Publishable Key of the Tenant. A Secret Key is refused. */
  publishableKey: string | undefined;
  /** The id of the Tenant (`tnt_…`). */
  tenantId: string | undefined;
  /**
   * The origin at which a browser reaches auth-engine, such as `http://localhost:8080`. Only for
   * where that is not the host of the page, as with two ports of `localhost`.
   */
  browserUrl?: string | undefined;
  /** The language of the pages. Without it, the default language of the Tenant. */
  language?: Language;
  /**
   * The site key of the Tenant's Cloudflare Turnstile widget, which is public. The pages
   * show the widget on the ways that the Tenant guards. Without it those are left out.
   */
  turnstileSiteKey?: string | undefined;
  /** The name of the application, shown above the heading. Shown as given. */
  appName?: string | undefined;
  /** An image shown above the name: a path of the application, or an http or https address. */
  logo?: string | undefined;
  /**
   * A two-letter country code, such as `TH`: a phone number typed without `+` is read as one of
   * that country. Without it a number has to start with `+`, and nothing is guessed.
   */
  defaultCountry?: string | undefined;
  /**
   * The IANA name of a time zone, such as `Asia/Bangkok`: the dates that the pages write are
   * those of it. Without it they are those of the server's zone.
   */
  timeZone?: string | undefined;
  /**
   * How the button of a Sign-in Provider is named, and where it stands,
   * by the name of the provider: `{ google: {}, line: { label: 'LINE', icon: '/line.svg' } }`.
   * The buttons of those that are named come first, in this order, then Google, GitHub and the
   * others. Without a `label`, Google and GitHub show their names, and another the name it has at
   * the Tenant. `google` and `github` have their own marks and take no `icon`, which is otherwise
   * what `logo` can be.
   */
  providers?: ProviderLooks | undefined;
  /**
   * How the fields of the Tenant's Traits Schema are named, by the name of the Trait, what stands
   * under them, and the values of an `enum`: `{ first_name: { label: { en: 'First name', th:
   * 'ชื่อ' } }, size: { description: 'For the gift', choices: { S: 'Small' } } }`. A string holds
   * for both languages. Without words a field shows the `title` and the `description` of the
   * schema, or else its name made readable and no line, and a value shows itself. A name that no
   * flow lists is no error.
   */
  traits?: TraitWords | undefined;
  /**
   * What signing out of another application signs a person out of, on the `<SignOut />` page:
   * `'everything'` (when left out), `'application'`, or one of them for each client id.
   */
  signOut?: SignOutSetting | undefined;
  /**
   * `true` says that a proxy stands in front of this application and writes `X-Forwarded-For`
   * itself. Only then is that header passed to auth-engine with what this server sends for a
   * visitor: without such a proxy a client writes it, and could choose the address it is counted
   * by.
   */
  trustForwardedFor?: boolean;
}

export interface Connection {
  /** Where the User API is, without the version. */
  url: string;
  publishableKey: string;
}

// An offset such as "+07:00" is no name, and not every Node.js that is supported takes one.
const isTimeZone = (value: string) => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const isPath = (value: string) => {
  const base = 'http://application.invalid';
  // A browser drops tabs and line breaks and reads "\" as "/", so that "/\t/host" is a host.
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\s\p{Cc}]/u.test(value)) return false;
  return new URL(value, base).origin === base;
};

const isWebAddress = (value: string) => {
  if (!/^https?:\/\/[^\s\\\p{Cc}]+$/iu.test(value) || !URL.canParse(value)) return false;
  const { username, password } = new URL(value);
  return !username && !password;
};

const isOrigin = (value: string) =>
  isWebAddress(value) && new URL(value).origin === value.replace(/\/$/, '');

// As auth-engine names a Sign-in Provider.
const providerNames = /^[a-z][a-z0-9-]{0,31}$/;

const isImage = (value: string) => isPath(value) || isWebAddress(value);

function checkProviders(providers: unknown) {
  if (typeof providers !== 'object' || providers === null || Array.isArray(providers)) {
    throw new Error(
      'createAuthEngine: `providers` has to be `{ <name>: { label?, icon? } }`, by the names of ' +
        'the Sign-in Providers of the Tenant.',
    );
  }
  for (const [name, look] of Object.entries(providers as Record<string, unknown>)) {
    if (!providerNames.test(name)) {
      throw new Error(
        `createAuthEngine: \`providers.${name}\` is not the name of a Sign-in Provider: lower-case ` +
          'letters, digits and hyphens, beginning with a letter.',
      );
    }
    if (typeof look !== 'object' || look === null || Array.isArray(look)) {
      throw new Error(`createAuthEngine: \`providers.${name}\` has to be \`{ label?, icon? }\`.`);
    }
    const { label, icon } = look as { label?: unknown; icon?: unknown };
    if (label !== undefined && (typeof label !== 'string' || !label.trim())) {
      throw new Error(`createAuthEngine: \`providers.${name}.label\` is blank or not a string.`);
    }
    if (icon === undefined) continue;
    if (name === 'google' || name === 'github') {
      throw new Error(
        `createAuthEngine: \`providers.${name}.icon\` cannot be given: the mark of this provider ` +
          'is its company’s own.',
      );
    }
    if (typeof icon !== 'string' || !isImage(icon)) {
      throw new Error(
        `createAuthEngine: \`providers.${name}.icon\` has to be a path of the application, such ` +
          'as "/line.svg", or an http or https address, with no user or password.',
      );
    }
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isWords = (value: unknown) => typeof value === 'string' && value.trim() !== '';

function checkText(text: unknown, where: string) {
  if (isWords(text)) return;
  const entries = isRecord(text) ? Object.entries(text) : [];
  if (entries.length > 0 && entries.every(([of, said]) => /^(en|th)$/.test(of) && isWords(said))) {
    return;
  }
  throw new Error(
    `createAuthEngine: \`${where}\` has to be words, or \`{ en?, th? }\` with words for each.`,
  );
}

function checkTraits(traits: unknown) {
  if (!isRecord(traits)) {
    throw new Error(
      'createAuthEngine: `traits` has to be `{ <name>: { label?, description?, choices? } }`, by ' +
        'the names of the Traits of the Tenant.',
    );
  }
  for (const [name, words] of Object.entries(traits)) {
    if (
      !isRecord(words) ||
      Object.keys(words).some((key) => !/^(label|description|choices)$/.test(key))
    ) {
      throw new Error(
        `createAuthEngine: \`traits.${name}\` has to be \`{ label?, description?, choices? }\`.`,
      );
    }
    const { label, description, choices } = words;
    if (label !== undefined) checkText(label, `traits.${name}.label`);
    if (description !== undefined) checkText(description, `traits.${name}.description`);
    if (choices === undefined) continue;
    if (!isRecord(choices)) {
      throw new Error(
        `createAuthEngine: \`traits.${name}.choices\` has to be \`{ <value>: <words> }\`.`,
      );
    }
    for (const [value, text] of Object.entries(choices)) {
      checkText(text, `traits.${name}.choices.${value}`);
    }
  }
}

const refuseSecretKey = (publishableKey: string | undefined) => {
  if (publishableKey?.trim().startsWith('sk_')) {
    throw new Error(
      'createAuthEngine: `publishableKey` holds a Secret Key. This library takes the ' +
        'Publishable Key (pk_…) only. Keep the Secret Key out of this configuration.',
    );
  }
};

// A secret of Turnstile is not told from a site key by anything that Cloudflare documents, but
// for those that it publishes for tests.
const refuseSecretSiteKey = (siteKey: string | undefined) => {
  const value = siteKey?.trim() ?? '';
  if (value.startsWith('sk_') || /^[123]x0{30,}AA$/.test(value)) {
    throw new Error(
      'createAuthEngine: `turnstileSiteKey` holds a secret key. Give the site key of the ' +
        'Turnstile widget, which is public; the secret key is set at the Tenant.',
    );
  }
};

/** Checks what can be checked while the application is built, where values may be missing. */
export function checkOptions(options: AuthEngineOptions): void {
  refuseSecretKey(options.publishableKey);
  refuseSecretSiteKey(options.turnstileSiteKey);
  // Either may be missing while the application is built, as an unset variable is.
  if (options.tenantId && !isTenantId(options.tenantId)) {
    throw new Error('createAuthEngine: `tenantId` has to be the id of the Tenant, `tnt_…`.');
  }
  if (options.browserUrl && !isOrigin(options.browserUrl)) {
    throw new Error(
      'createAuthEngine: `browserUrl` has to be an http or https origin with no path, such as ' +
        '"http://localhost:8080". Leave it out where the pages and `/v1/` are on one host.',
    );
  }
  if (options.appName !== undefined && !options.appName.trim()) {
    throw new Error('createAuthEngine: `appName` is blank. Give a name or leave it out.');
  }
  const { logo } = options;
  if (logo !== undefined && !isImage(logo)) {
    throw new Error(
      'createAuthEngine: `logo` has to be a path of the application, such as "/logo.svg", ' +
        'or an http or https address, with no user or password.',
    );
  }
  if (options.providers !== undefined) checkProviders(options.providers);
  if (options.traits !== undefined) checkTraits(options.traits);
  if (options.signOut !== undefined && !isSignOutSetting(options.signOut)) {
    throw new Error(
      "createAuthEngine: `signOut` has to be 'everything', 'application', or " +
        '`{ default?, clients: { oac_…: … } }` with one of the two for each client id.',
    );
  }
  const { defaultCountry } = options;
  if (defaultCountry !== undefined && !isPhoneCountry(defaultCountry)) {
    throw new Error(
      'createAuthEngine: `defaultCountry` has to be the two-letter code of a country, in ' +
        'capitals, such as "TH".',
    );
  }
  const { timeZone } = options;
  if (timeZone !== undefined && !isTimeZone(timeZone)) {
    throw new Error(
      'createAuthEngine: `timeZone` has to be the IANA name of a time zone, such as ' +
        '"Asia/Bangkok".',
    );
  }
}

/** What is needed to reach auth-engine, checked when it is first needed. */
export function connectionOf({ url, publishableKey }: AuthEngineOptions): Connection {
  const address = url && URL.canParse(url) ? new URL(url) : undefined;
  if (
    !address ||
    !['http:', 'https:'].includes(address.protocol) ||
    address.username ||
    address.password ||
    address.search ||
    address.hash
  ) {
    throw new Error(
      'createAuthEngine: `url` has to be the http or https address of auth-engine, with no user, ' +
        'query or fragment. Is its environment variable set?',
    );
  }
  if (!publishableKey) {
    throw new Error(
      'createAuthEngine: `publishableKey` is missing. Is its environment variable set?',
    );
  }
  return { url: address.href.replace(/\/+$/, ''), publishableKey };
}

/** The id of the Tenant, checked when it is first needed, as the address and the key are. */
export function tenantIdOf({ tenantId }: AuthEngineOptions): string {
  if (!tenantId) {
    throw new Error(
      'createAuthEngine: `tenantId` is missing. Give the id of the Tenant (tnt_…). Is its ' +
        'environment variable set?',
    );
  }
  return tenantId;
}
