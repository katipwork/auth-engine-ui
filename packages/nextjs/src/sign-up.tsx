import {
  isPhoneCountry,
  signInError,
  signUpWays,
  type SignInOptions,
} from '@katipwork/auth-engine-core';
import { connection } from 'next/server.js';
import type { Layout } from './card.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { SignUpForm } from './sign-up-form.js';
import { report } from './upstream.js';

/**
 * The sign-up page of the Tenant, for a server component. The link of a verification message
 * opens this page too.
 */
export async function SignUp({ auth, layout = 'page' }: { auth: AuthEngine; layout?: Layout }) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  const api = client();

  let tenant: SignInOptions | undefined;
  let unreadable: 'unreachable' | 'not_available' | undefined;
  try {
    tenant = await api.getSignInOptions();
  } catch (cause) {
    report(`Could not read the sign-in options: ${String(cause)}`);
    unreadable = signInError(cause).kind === 'unreachable' ? 'unreachable' : 'not_available';
  }

  // Only plain values go to the browser: never the address of auth-engine or the key.
  return (
    <SignUpForm
      layout={layout}
      language={options.language ?? tenant?.default_language ?? 'en'}
      afterSignIn={options.afterSignIn}
      {...(tenant ? { ways: signUpWays(tenant) } : {})}
      {...(options.pages?.signIn ? { signIn: options.pages.signIn } : {})}
      {...(options.defaultCountry && isPhoneCountry(options.defaultCountry)
        ? { defaultCountry: options.defaultCountry }
        : {})}
      {...(options.appName ? { appName: options.appName } : {})}
      {...(options.logo ? { logo: options.logo } : {})}
      {...(unreadable ? { initialError: { kind: unreadable } } : {})}
    />
  );
}
