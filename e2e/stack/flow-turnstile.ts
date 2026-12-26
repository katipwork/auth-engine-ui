// The Tenants of the tests of Turnstile in Browser Flows.
import { randomBytes } from 'node:crypto';
import { turnstileSecrets } from './siteverify.js';
import { createTenant } from './tenants.js';

type Created = Awaited<ReturnType<typeof createTenant>>;

/** A site key that Cloudflare publishes for tests. The pages are told no other. */
export const turnstileSiteKey = '1x00000000000000000000AA';
/** The number that has an account. Only one test sends to it: a number gets one SMS a minute. */
export const turnstileNumber = '+66812340501';

export async function setupFlowTurnstile(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  const tenants: Record<string, { secret: string; operations: string[]; noSiteKey?: true }> = {
    // Every operation that can be guarded.
    ALL: {
      secret: turnstileSecrets.good,
      operations: ['sign_in_code', 'registration', 'new_code', 'reset_request'],
    },
    UNKNOWN: { secret: turnstileSecrets.unknown, operations: ['sign_in_code'] },
    DOWN: { secret: turnstileSecrets.down, operations: ['sign_in_code'] },
    // Guards another code of a sign-up and nothing else.
    NEW_CODE: { secret: turnstileSecrets.good, operations: ['new_code'] },
    // Guards asking for a reset link, in an application that names no site key.
    NO_KEY: { secret: turnstileSecrets.good, operations: ['reset_request'], noSiteKey: true },
  };
  for (const [name, { secret, operations, noSiteKey }] of Object.entries(tenants)) {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      email_code_sign_in: 'enabled',
      identifier_kinds: ['email', 'phone'],
      sms_allowed_prefixes: ['+66'],
      email_sender: 'http',
      http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        sign_in_by_client_address: 1000,
        sign_in_code_by_client_address: 1000,
        registration_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
        reset_request_by_client_address: 1000,
        reset_token_by_client_address: 1000,
        sms_by_client_address: 1000,
      },
    });
    await created.configure({ captcha: { secret_key: secret, operations } });
    if (name === 'ALL') await created.createPhoneUser(turnstileNumber);
    const origin = await oneHost(created, `turnstile-${name.toLowerCase()}`, {
      ...(noSiteKey ? {} : { EXAMPLE_TURNSTILE_SITE_KEY: turnstileSiteKey }),
      EXAMPLE_DEFAULT_COUNTRY: 'TH',
    });
    await created.configure({
      browser_sign_up_url: `${origin}/flows/signup`,
      browser_password_reset_url: `${origin}/flows/forgot-password`,
    });
    process.env[`E2E_TURNSTILE_${name}_URL`] = origin;
    process.env[`E2E_TURNSTILE_${name}_TENANT`] = created.id;
    process.env[`E2E_TURNSTILE_${name}_SECRET_KEY`] = created.secretKey;
  }
}
