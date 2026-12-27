// The one place for the configuration, on the server only.
import { createAuthEngine, type SignOutSetting } from '@katipwork/auth-engine-nextjs/server';

// Such as `application`, or the JSON of `{ "clients": { "oac_…": "application" } }`.
const signOut = process.env['EXAMPLE_SIGN_OUT'];

export const auth = createAuthEngine({
  url: process.env['AUTH_ENGINE_URL'],
  publishableKey: process.env['AUTH_ENGINE_PUBLISHABLE_KEY'],
  tenantId: process.env['AUTH_ENGINE_TENANT_ID'],
  // Only where the browser reaches auth-engine on another origin, as on localhost.
  browserUrl: process.env['AUTH_ENGINE_BROWSER_URL'],
  appName: process.env['EXAMPLE_APP_NAME'],
  logo: process.env['EXAMPLE_LOGO'],
  // Such as TH, so that a phone number can be typed as people write it there.
  defaultCountry: process.env['EXAMPLE_DEFAULT_COUNTRY'],
  // For the ways that a Tenant guards with Turnstile. Public, unlike its secret.
  turnstileSiteKey: process.env['EXAMPLE_TURNSTILE_SITE_KEY'],
  // The JSON of `{ "line": { "label": "LINE", "icon": "/line.svg" } }`.
  providers: process.env['EXAMPLE_PROVIDERS']
    ? JSON.parse(process.env['EXAMPLE_PROVIDERS'])
    : undefined,
  // The JSON of `{ "first_name": { "label": { "en": "First name", "th": "ชื่อ" } } }`, with
  // `description` and `choices` beside `label`.
  traits: process.env['EXAMPLE_TRAITS'] ? JSON.parse(process.env['EXAMPLE_TRAITS']) : undefined,
  // For `/logout`, where another application sends a person who signs out there.
  signOut: signOut?.startsWith('{') ? JSON.parse(signOut) : (signOut as SignOutSetting | undefined),
  // Only where a proxy in front writes X-Forwarded-For itself.
  trustForwardedFor: process.env['AUTH_ENGINE_TRUST_FORWARDED_FOR'] === 'true',
});
