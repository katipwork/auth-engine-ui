// The one place for the configuration, on the server only.
import { createAuthEngine } from '@katipwork/auth-engine-nextjs/server';

export const auth = createAuthEngine({
  url: process.env['AUTH_ENGINE_URL'],
  publishableKey: process.env['AUTH_ENGINE_PUBLISHABLE_KEY'],
  afterSignIn: '/account',
  // Only where a proxy in front writes X-Forwarded-For itself.
  trustForwardedFor: process.env['AUTH_ENGINE_TRUST_FORWARDED_FOR'] === 'true',
});
