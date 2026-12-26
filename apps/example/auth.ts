// The one place for the configuration, on the server only.
import { createAuthEngine } from '@katipwork/auth-engine-nextjs/server';

export const auth = createAuthEngine({
  url: process.env['AUTH_ENGINE_URL'],
  publishableKey: process.env['AUTH_ENGINE_PUBLISHABLE_KEY'],
  // For the pages under `/flows`, which go through Browser Flows.
  tenantId: process.env['AUTH_ENGINE_TENANT_ID'],
  // Only where the browser reaches auth-engine on another origin, as on localhost.
  browserUrl: process.env['AUTH_ENGINE_BROWSER_URL'],
  afterSignIn: '/account',
  // Left out by the browser tests that need an application with no pages named.
  pages: process.env['EXAMPLE_NO_PAGES']
    ? {}
    : { signIn: '/login', signUp: '/signup', forgotPassword: '/forgot-password' },
  appName: process.env['EXAMPLE_APP_NAME'],
  logo: process.env['EXAMPLE_LOGO'],
  // Such as TH, so that a phone number can be typed as people write it there.
  defaultCountry: process.env['EXAMPLE_DEFAULT_COUNTRY'],
  // Only where a proxy in front writes X-Forwarded-For itself.
  trustForwardedFor: process.env['AUTH_ENGINE_TRUST_FORWARDED_FOR'] === 'true',
});
