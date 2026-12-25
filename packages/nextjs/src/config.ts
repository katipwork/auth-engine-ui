import type { Language } from '@katipwork/auth-engine-core';

export interface AuthEngineOptions {
  /** The address of auth-engine, as this server reaches it. */
  url: string | undefined;
  /** The Publishable Key of the Tenant. A Secret Key is refused. */
  publishableKey: string | undefined;
  /** The path of the application to go to after signing in. */
  afterSignIn: string;
  /** The language of the pages. Without it, the default language of the Tenant. */
  language?: Language;
  /** The name of the application, shown above the heading. Shown as given. */
  appName?: string | undefined;
  /** An image shown above the name: a path of the application, or an http or https address. */
  logo?: string | undefined;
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

const isWebAddress = (value: string) =>
  /^https?:\/\/[^\s\\\p{Cc}]+$/iu.test(value) && URL.canParse(value);

const refuseSecretKey = (publishableKey: string | undefined) => {
  if (publishableKey?.trim().startsWith('sk_')) {
    throw new Error(
      'createAuthEngine: `publishableKey` holds a Secret Key. This library takes the ' +
        'Publishable Key (pk_…) only. Keep the Secret Key out of this configuration.',
    );
  }
};

/** Checks what can be checked while the application is built, where values may be missing. */
export function checkOptions(options: AuthEngineOptions): void {
  refuseSecretKey(options.publishableKey);
  if (!isPath(options.afterSignIn)) {
    throw new Error(
      'createAuthEngine: `afterSignIn` has to be a path of the application, such as "/account".',
    );
  }
  if (options.appName !== undefined && !options.appName.trim()) {
    throw new Error('createAuthEngine: `appName` is blank. Give a name or leave it out.');
  }
  const { logo } = options;
  if (logo !== undefined && !isPath(logo) && !isWebAddress(logo)) {
    throw new Error(
      'createAuthEngine: `logo` has to be a path of the application, such as "/logo.svg", ' +
        'or an http or https address.',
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
