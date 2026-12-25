import type { SignInOptions } from './client.js';

/** What a sign-in page offers. */
export interface SignInWays {
  /** An email address with a password. */
  email: boolean;
  /** A code or a link sent to an email address. */
  emailCode: boolean;
  /** A code sent by SMS, which has no switch of its own. */
  phone: boolean;
}

/** Without the options, which auth-engine could not give, the page is the one of a password. */
export function signInWays(options?: SignInOptions): SignInWays {
  if (!options) return { email: true, emailCode: false, phone: false };
  const email = options.identifier_kinds.includes('email');
  return {
    email,
    emailCode: email && options.email_code_sign_in === 'enabled',
    phone: options.identifier_kinds.includes('phone'),
  };
}
