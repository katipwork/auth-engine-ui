// The Tenants of the tests of a forgotten password and of an invitation. None of them has a
// `password_reset_link_url` or an `invitation_link_url`: a flow needs neither.
import { randomBytes } from 'node:crypto';
import type { startAuthEngine } from './docker.js';
import { createTenant } from './tenants.js';

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;
type Tenant = Awaited<ReturnType<typeof createTenant>> & { users: Record<string, string> };

export async function setupPasswordFlows({
  engine,
  tenant,
  oneHost,
  devRewrite,
  local,
}: {
  engine: Engine;
  tenant: (configuration: Partial<Parameters<typeof createTenant>[2]>) => Promise<Tenant>;
  oneHost: (created: Tenant, log: string) => Promise<string>;
  devRewrite: (created: Tenant) => Promise<string>;
  /** A Tenant that has no Sender, and its application on two ports of localhost. */
  local: { tenant: Tenant; origin: string };
}) {
  const sender = {
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  } as const;
  const pages = (origin: string) => ({
    browser_password_reset_url: `${origin}/flows/forgot-password`,
    browser_invitation_url: `${origin}/flows/invitation`,
  });

  // Every test makes a User of its own: an address is sent one link in five minutes.
  const main = await tenant(sender);
  const origin = await oneHost(main, 'password');
  // A minimum of its own, which the page can know from the flow alone.
  await main.configure({ ...pages(origin), min_password_length: 10 });
  await main.limit({
    rate_limits: { reset_request_by_client_address: 1000, reset_token_by_client_address: 1000 },
  });

  // Takes phone numbers only, so that no link can be asked for.
  const phones = {
    ...(await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      identifier_kinds: ['phone'],
      sms_allowed_prefixes: ['+66'],
      ...sender,
    })),
    users: {},
  };
  const closed = await oneHost(phones, 'closed');
  await phones.configure(pages(closed));

  await local.tenant.configure(pages(local.origin));

  const developed = await tenant(sender);
  const developedOrigin = await devRewrite(developed);
  await developed.configure(pages(developedOrigin));
  await developed.limit({
    rate_limits: { reset_request_by_client_address: 1000, reset_token_by_client_address: 1000 },
  });

  Object.assign(process.env, {
    E2E_PASSWORD_FLOWS_URL: origin,
    E2E_PASSWORD_FLOWS_TENANT: main.id,
    E2E_PASSWORD_FLOWS_SECRET_KEY: main.secretKey,
    E2E_PASSWORD_FLOWS_CLOSED_URL: closed,
    E2E_PASSWORD_FLOWS_CLOSED_TENANT: phones.id,
    E2E_PASSWORD_FLOWS_DEV_URL: developedOrigin,
    E2E_PASSWORD_FLOWS_DEV_SECRET_KEY: developed.secretKey,
  });
}
