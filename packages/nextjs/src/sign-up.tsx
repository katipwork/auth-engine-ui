import { isPhoneCountry, signUpWays } from '@katipwork/auth-engine-core';
import type { Layout } from './card.js';
import type { AuthEngine } from './server.js';
import { SignUpForm } from './sign-up-form.js';
import { tenantPage } from './tenant-page.js';

/**
 * The sign-up page of the Tenant, for a server component. The link of a verification message
 * opens this page too.
 */
export async function SignUp({ auth, layout = 'page' }: { auth: AuthEngine; layout?: Layout }) {
  const { tenant, error, options, pages, language, brand } = await tenantPage(auth);
  const unreadable = error && (error.kind === 'unreachable' ? 'unreachable' : 'not_available');

  // Only plain values go to the browser: never the address of auth-engine or the key.
  return (
    <SignUpForm
      layout={layout}
      language={language}
      afterSignIn={options.afterSignIn}
      {...(tenant ? { ways: signUpWays(tenant) } : {})}
      {...(pages.signIn ? { signIn: pages.signIn } : {})}
      {...(options.defaultCountry && isPhoneCountry(options.defaultCountry)
        ? { defaultCountry: options.defaultCountry }
        : {})}
      {...brand}
      {...(unreadable ? { initialError: { kind: unreadable } } : {})}
    />
  );
}
