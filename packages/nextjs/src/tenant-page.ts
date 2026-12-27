import { signInError, type SignInError, type SignInOptions } from '@katipwork/auth-engine-core';
import { connection } from 'next/server.js';
import { internals } from './internals.js';
import { isNotThere, reportTooOld } from './too-old.js';
import type { AuthEngine } from './server.js';
import { report } from './upstream.js';

/** What a server component of a page reads: the options of the Tenant and of the application. */
export async function tenantPage(auth: AuthEngine) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  const api = client();

  let tenant: SignInOptions | undefined;
  let error: SignInError | undefined;
  let tooOld = false;
  try {
    tenant = await api.getSignInOptions();
  } catch (cause) {
    tooOld = isNotThere(cause);
    if (tooOld) reportTooOld('a request for the sign-in options');
    else report(`Could not read the sign-in options: ${String(cause)}`);
    error = signInError(cause);
  }

  return {
    tenant,
    /** Why the options of the Tenant could not be read. */
    error,
    /** auth-engine has no sign-in options, so it is one that no page works with. */
    tooOld,
    options,
    language: options.language ?? tenant?.default_language ?? 'en',
    brand: {
      ...(options.appName ? { appName: options.appName } : {}),
      ...(options.logo ? { logo: options.logo } : {}),
    },
  };
}
