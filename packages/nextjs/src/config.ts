import {
  isPhoneCountry,
  isSignOutSetting,
  isTenantId,
  type Language,
  type ProviderLooks,
  type SignOutSetting,
} from '@katipwork/auth-engine-core';

/**
 * The paths of the pages of the application, one for each way in. A link to a page that is not
 * named is not drawn.
 */
export interface Pages {
  /** Where `<SignIn />` is. */
  signIn?: string | undefined;
  /** Where `<SignUp />` is. */
  signUp?: string | undefined;
  /** Where the page for a forgotten password is. */
  forgotPassword?: string | undefined;
}

export interface AuthEngineOptions {
  /** The address of auth-engine, as this server reaches it. */
  url: string | undefined;
  /** The Publishable Key of the Tenant. A Secret Key is refused. */
  publishableKey: string | undefined;
  /** The id of the Tenant (`tnt_…`). The pages of `/flows` need it. */
  tenantId?: string | undefined;
  /**
   * The origin at which a browser reaches auth-engine, such as `http://localhost:8080`. Only for
   * where that is not the host of the page, as with two ports of `localhost`.
   */
  browserUrl?: string | undefined;
  /** The path of the application to go to after signing in. */
  afterSignIn: string;
  pages?: Pages | undefined;
  /** The language of the pages. Without it, the default language of the Tenant. */
  language?: Language;
  /**
   * The site key of the Tenant's Cloudflare Turnstile widget, which is public. The pages of
   * `/flows` show the widget on the ways that the Tenant guards. Without it those are left out.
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
   * How the button of a Sign-in Provider is named on the pages of `/flows`, and where it stands,
   * by the name of the provider: `{ google: {}, line: { label: 'LINE', icon: '/line.svg' } }`.
   * The buttons of those that are named come first, in this order, then Google, GitHub and the
   * others. Without a `label`, Google and GitHub show their names, and another the name it has at
   * the Tenant. `google` and `github` have their own marks and take no `icon`, which is otherwise
   * what `logo` can be.
   */
  providers?: ProviderLooks | undefined;
  /**
   * What signing out of another application signs a person out of, on the `<SignOut />` page:
   * `'everything'` (when left out), `'application'`, or one of them for each client id.
   */
  signOut?: SignOutSetting | undefined;
  /**
   * `true` says that a proxy stands in front of this application and writes `X-Forwarded-For`
   * itself. Only then is that header passed to auth-engine: without such a proxy a client writes
   * it, and could choose the address its wrong passwords are counted by.
   */
  trustForwardedFor?: boolean;
}

export interface Connection {
  /** Where the User API is, without the version. */
  url: string;
  publishableKey: string;
}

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
  if (!isPath(options.afterSignIn)) {
    throw new Error(
      'createAuthEngine: `afterSignIn` has to be a path of the application, such as "/account".',
    );
  }
  for (const [name, path] of Object.entries(options.pages ?? {})) {
    if (path !== undefined && !isPath(path)) {
      throw new Error(
        `createAuthEngine: \`pages.${name}\` has to be a path of the application, such as "/login".`,
      );
    }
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

/** The id of the Tenant, which the pages of `/flows` cannot do without. */
export function tenantIdOf({ tenantId }: AuthEngineOptions): string {
  if (!tenantId) {
    throw new Error(
      'createAuthEngine: `tenantId` is missing, which the components of ' +
        '`@katipwork/auth-engine-nextjs/flows` need. Give the id of the Tenant (tnt_…). Is its ' +
        'environment variable set?',
    );
  }
  return tenantId;
}
