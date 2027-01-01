// The Tenants and applications of the tests of consent, and of a sign-in that is for another
// application. They stand on the set-up of the tests of sign-out.
import { randomBytes } from 'node:crypto';
import { startAuthjsApp } from './authjs-app.js';
import type { startAuthEngine } from './docker.js';
import type { setupSignOut } from './sign-out.js';

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;
type Provider = Awaited<ReturnType<typeof setupSignOut>>;

/** What the application that asks may ask for. */
const scope = ['openid', 'email', 'phone', 'offline_access', 'read:orders'];

export async function setupConsent(
  engine: Engine,
  onStop: (stop: () => Promise<unknown>) => void,
  { engineUrl, other, tenant, register, site }: Provider,
) {
  const authjs = await startAuthjsApp();
  onStop(authjs.stop);

  // With a code by email and a reset, so that "Cancel" can be tried on their steps.
  const main = await tenant({
    identifier_kinds: ['email', 'phone'],
    sms_allowed_prefixes: ['+66'],
    email_code_sign_in: 'enabled',
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  });
  // Not a name that the applications of the tests of sign-out have: one application holds both.
  await register(main, 'Board', { scope, skip_consent: false });
  const asked = await register(main, 'Authjs', {
    scope: ['openid', 'email'],
    skip_consent: false,
    redirectUri: authjs.redirectUri,
  });
  authjs.use({
    issuer: `${engineUrl}/v1/tenants/${main.id}`,
    id: asked.client_id,
    secret: asked.client_secret,
  });
  const origin = await site(main, 'everything');
  await main.configure({ browser_recovery_url: `${origin}/forgot-password` });

  // With a second step between the first and the consent page: a Second Factor for every account,
  // and a phone number.
  const second = await tenant({
    second_factor_policy: 'required',
    identifier_kinds: ['email', 'phone'],
    required_identifier_kinds: ['phone'],
    sms_allowed_prefixes: ['+66'],
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  });
  await register(second, 'Club', { scope: ['openid', 'email'], skip_consent: false });
  const secondOrigin = await site(second, 'everything', { EXAMPLE_DEFAULT_COUNTRY: 'TH' });

  // One for the tests of a Recovery, which change its `second_factor_policy`.
  const recovery = await tenant({ second_factor_policy: 'required' });
  await register(recovery, 'Vault');
  const recoveryOrigin = await site(recovery, 'everything');

  // One whose `allowed_urls` do not list the origin of its pages.
  const unlisted = await tenant();
  await register(unlisted, 'Unlisted', { scope: ['openid'], skip_consent: false });
  await site(unlisted, 'everything');
  await unlisted.configure({ allowed_urls: ['https://elsewhere.example'] });

  Object.assign(process.env, {
    E2E_CONSENT_URL: origin,
    E2E_CONSENT_SECRET_KEY: main.secretKey,
    E2E_CONSENT_PUBLISHABLE_KEY: main.publishableKey,
    E2E_CONSENT_API_URL: engineUrl,
    E2E_CONSENT_APP_URL: other.origin,
    E2E_CONSENT_AUTHJS_URL: authjs.origin,
    E2E_CONSENT_SECOND_URL: secondOrigin,
    E2E_CONSENT_SECOND_SECRET_KEY: second.secretKey,
    E2E_CONSENT_RECOVERY_URL: recoveryOrigin,
    E2E_CONSENT_RECOVERY_KEYS: JSON.stringify([recovery.publishableKey, recovery.secretKey]),
    E2E_CONSENT_UNLISTED_SECRET_KEY: unlisted.secretKey,
  });
}
