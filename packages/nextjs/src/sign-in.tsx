import {
  isPhoneCountry,
  signInError,
  signInWays,
  type SignInError,
  type SignInOptions,
} from '@katipwork/auth-engine-core';
import { connection } from 'next/server.js';
import type { Layout } from './card.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { SignInForm } from './sign-in-form.js';
import { report } from './upstream.js';

/** The sign-in page of the Tenant, for a server component. */
export async function SignIn({ auth, layout = 'page' }: { auth: AuthEngine; layout?: Layout }) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  const api = client();

  let tenant: SignInOptions | undefined;
  let error: SignInError | undefined;
  try {
    tenant = await api.getSignInOptions();
  } catch (cause) {
    report(`Could not read the sign-in options: ${String(cause)}`);
    error = signInError(cause);
  }

  // Only plain values go to the browser: never the address of auth-engine or the key.
  return (
    <SignInForm
      layout={layout}
      language={options.language ?? tenant?.default_language ?? 'en'}
      afterSignIn={options.afterSignIn}
      ways={signInWays(tenant)}
      {...(options.pages?.forgotPassword ? { forgotPassword: options.pages.forgotPassword } : {})}
      {...(options.defaultCountry && isPhoneCountry(options.defaultCountry)
        ? { defaultCountry: options.defaultCountry }
        : {})}
      {...(tenant?.sign_up === 'open' && options.pages?.signUp
        ? { signUp: options.pages.signUp }
        : {})}
      {...(options.appName ? { appName: options.appName } : {})}
      {...(options.logo ? { logo: options.logo } : {})}
      {...(error ? { initialError: error } : {})}
    />
  );
}
