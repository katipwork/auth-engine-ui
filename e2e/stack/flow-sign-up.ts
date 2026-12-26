// The Tenants of the tests of signing up in Browser Flows. None of them has a
// `verification_link_url`: a flow needs none.
import { randomBytes } from 'node:crypto';
import type { setupSignOut } from './sign-out.js';
import { createTenant } from './tenants.js';

type Created = Awaited<ReturnType<typeof createTenant>>;

/** The one password that the stand-in for Have I Been Pwned knows of. */
export const breachedPassword = 'a password from a breach';

export async function setupFlowSignUp(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  const sender = {
    email_sender: 'http' as const,
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  };
  const ways = {
    identifier_kinds: ['email', 'phone'] as ('email' | 'phone')[],
    email_code_sign_in: 'enabled' as const,
    sms_allowed_prefixes: ['+66'],
  };
  const required = (name: string) => ({
    type: 'object',
    properties: { [name]: { type: 'string' } },
    required: [name],
  });
  const tenants = {
    // With a minimum length of its own, which the page can know from the flow alone.
    SIGNUP: {
      log: 'sign-up',
      configuration: ways,
      then: { breached_password_check: 'enabled', min_password_length: 10 },
    },
    // Phone numbers only.
    PHONE: {
      log: 'sign-up-phone',
      configuration: { identifier_kinds: ['phone'], sms_allowed_prefixes: ['+66'] },
    },
    // Tells that an address has an account.
    UNPROTECTED: {
      log: 'sign-up-unprotected',
      configuration: { ...ways, enumeration_protection: 'disabled' },
    },
    CLOSED: { log: 'sign-up-closed', configuration: { sign_up: 'closed' } },
    // Those that a test closes while its page is open, one for each project.
    CLOSING: { log: 'sign-up-closing', configuration: {} },
    CLOSING_NO_JS: { log: 'sign-up-closing-no-js', configuration: {} },
    // A Second Factor for every account.
    SECOND: { log: 'sign-up-second', configuration: { second_factor_policy: 'required' } },
    // A required Trait that the User manages, and one that only the backend can give.
    TRAIT: {
      log: 'sign-up-trait',
      configuration: ways,
      traits: { schema: required('full_name'), user_managed: ['full_name'] },
    },
    TRAIT_UNMANAGED: {
      log: 'sign-up-trait-unmanaged',
      configuration: {},
      traits: { schema: required('plan') },
    },
    // Guards registering with Turnstile, whose widget no page shows yet.
    GUARDED: {
      log: 'sign-up-guarded',
      configuration: ways,
      then: { captcha: { secret_key: 'browser-tests', operations: ['registration'] } },
    },
  };

  for (const [name, set] of Object.entries(tenants)) {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      ...sender,
      ...(set.configuration as Partial<Parameters<typeof createTenant>[2]>),
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        registration_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
        sms_by_client_address: 1000,
        sign_in_by_client_address: 1000,
      },
    });
    if ('then' in set) await created.configure(set.then);
    if ('traits' in set) {
      const response = await fetch(`${engine.url}/v1/admin/tenant/traits-schema`, {
        method: 'PUT',
        headers: { 'X-Auth-Engine-Key': created.secretKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(set.traits),
      });
      if (!response.ok) throw new Error(`Setting a Traits Schema: ${response.status}`);
    }
    const origin = await oneHost(created, set.log, {
      EXAMPLE_DEFAULT_COUNTRY: 'TH',
      EXAMPLE_APP_NAME: 'Shop',
    });
    await created.configure({
      browser_sign_up_url: `${origin}/flows/signup`,
      allowed_urls: ['http://localhost', `${origin}/flows/account?from=cart`],
    });
    process.env[`E2E_FLOW_SIGNUP_${name}_URL`] = origin;
    process.env[`E2E_FLOW_SIGNUP_${name}_TENANT`] = created.id;
    process.env[`E2E_FLOW_SIGNUP_${name}_KEYS`] = JSON.stringify([
      created.publishableKey,
      created.secretKey,
    ]);
  }
}

type Provider = Awaited<ReturnType<typeof setupSignOut>>;

/** The Tenants that sign people up on the way to another application. */
export async function setupSignUpForApplication(
  engine: { senderUrl: string },
  { engineUrl, tenant, register, site }: Provider,
) {
  // Those that a test closes while their page is open are one for each project.
  for (const [name, application] of [
    ['APP', 'Cafe'],
    ['APP_CLOSING', 'Bakery'],
    ['APP_CLOSING_NO_JS', 'Bakery without a script'],
  ] as const) {
    const created = await tenant({
      email_code_sign_in: 'enabled',
      email_sender: 'http',
      http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        registration_by_client_address: 1000,
        verification_by_client_address: 1000,
        oauth2_authorize_by_client_address: 5000,
        oauth2_challenge_by_client_address: 1000,
      },
    });
    await register(created, application, { scope: ['openid', 'email'], skip_consent: false });
    const origin = await site(created, 'everything');
    await created.configure({ browser_sign_up_url: `${origin}/flows/signup` });
    process.env[`E2E_FLOW_SIGNUP_${name}_URL`] = origin;
    process.env[`E2E_FLOW_SIGNUP_${name}_KEYS`] = JSON.stringify([engineUrl, created.secretKey]);
  }
}
