// The example application built a second time, with Cache Components on, and one Tenant that has
// every page: `apps/example` is told which build to serve by `EXAMPLE_CACHE_COMPONENTS`.
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { addProvider } from './flow-codes.js';
import { setTraits } from './flow-traits.js';
import type { setupSignOut } from './sign-out.js';

type Provider = Awaited<ReturnType<typeof setupSignOut>>;

export async function setupCacheComponents(
  engine: { senderUrl: string },
  { engineUrl, tenant, register, site }: Provider,
  logs: string,
) {
  const created = await tenant({
    email_code_sign_in: 'enabled',
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  });
  await created.limit({
    rate_limits: {
      browser_flow_by_client_address: 5000,
      sign_in_by_client_address: 1000,
      registration_by_client_address: 1000,
      verification_by_client_address: 1000,
      new_code_by_client_address: 1000,
      reset_request_by_client_address: 1000,
      reset_token_by_client_address: 1000,
      oauth2_authorize_by_client_address: 5000,
      oauth2_challenge_by_client_address: 1000,
    },
  });
  // Not a name of another test: one application holds them all.
  await register(created, 'Cached', { scope: ['openid', 'email'], skip_consent: false });
  // Many fields on its sign-up page: far more than React sends in one part. None is required, so
  // that the other tests of this Tenant leave them empty.
  await setTraits(
    engineUrl,
    created.secretKey,
    Object.fromEntries(
      Array.from({ length: 40 }, (_, at) => [
        `extra_${at + 1}`,
        {
          type: 'string',
          title: `Extra ${at + 1}`,
          description: 'A field of the Tenant. '.repeat(4),
        },
      ]),
    ),
  );
  // What the server components send comes late, so that a page shows whether it waits for all.
  const lateParts = new URL('late-parts.mjs', import.meta.url).href;
  const log = join(logs, 'late-parts');
  const server = {
    EXAMPLE_CACHE_COMPONENTS: 'true',
    NODE_OPTIONS: `${process.env['NODE_OPTIONS'] ?? ''} --import=${lateParts}`,
    LATE_PARTS_LOG: log,
  };
  const origin = await site(created, 'everything', server);
  await created.configure({
    browser_sign_up_url: `${origin}/signup`,
    browser_password_reset_url: `${origin}/forgot-password`,
    browser_invitation_url: `${origin}/invitation`,
  });
  await addProvider(engineUrl, created.secretKey);
  // With a second step after the first: a Second Factor for every account.
  const second = await tenant({ second_factor_policy: 'required' });
  const secondOrigin = await site(second, 'everything', server);
  Object.assign(process.env, {
    E2E_CACHE_SECOND_URL: secondOrigin,
    E2E_CACHE_SECOND_SECRET_KEY: second.secretKey,
    E2E_CACHE_URL: origin,
    E2E_CACHE_SECRET_KEY: created.secretKey,
    E2E_CACHE_PUBLISHABLE_KEY: created.publishableKey,
    E2E_CACHE_TENANT: created.id,
    E2E_CACHE_API_URL: engineUrl,
    E2E_CACHE_LATE_PARTS_LOG: log,
  });
}
