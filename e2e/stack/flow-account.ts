// The Tenants of the tests of the account page. They are OAuth2 providers with a Sign-in Provider,
// so they stand on the set-up of the tests of sign-out. Each test makes Users of its own.
import { randomBytes } from 'node:crypto';
import type { startAuthEngine } from './docker.js';
import { setTraits } from './flow-traits.js';
import { clientSecret, startProvider } from './provider.js';
import type { setupSignOut } from './sign-out.js';

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;
type Provider = Awaited<ReturnType<typeof setupSignOut>>;

export async function setupFlowAccount(
  engine: Engine,
  onStop: (stop: () => Promise<unknown>) => void,
  { engineUrl, tenant, register, site }: Provider,
) {
  const provider = await startProvider(engine.gatewayAddress);
  onStop(provider.stop);
  await engine.reachThisMachine(engineUrl, provider.port);

  const common = () => ({
    identifier_kinds: ['email', 'phone'],
    sms_allowed_prefixes: ['+66'],
    email_code_sign_in: 'enabled',
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  });

  const create = async (name: string, configuration: object = {}) => {
    const created = await tenant({ ...common(), ...configuration });
    const response = await fetch(
      `${engineUrl}/v1/admin/tenant/configuration/sign-in-providers/line`,
      {
        method: 'PUT',
        headers: { 'X-Auth-Engine-Key': created.secretKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: 'browser-tests',
          client_secret: clientSecret,
          issuer: provider.issuer,
        }),
      },
    );
    if (!response.ok) throw new Error(`Adding a provider: ${await response.text()}`);
    await created.limit({
      rate_limits: {
        sign_in_code_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
        social_sign_in_by_client_address: 1000,
        social_exchange_by_client_address: 1000,
      },
    });
    await setTraits(
      engineUrl,
      created.secretKey,
      {
        first_name: { type: 'string', title: 'First name' },
        last_name: { type: 'string', title: 'Last name' },
      },
      [],
    );
    const origin = await site(created, 'everything', {
      EXAMPLE_DEFAULT_COUNTRY: 'TH',
      EXAMPLE_PROVIDERS: JSON.stringify({ line: { label: 'LINE' } }),
    });
    await created.configure({
      browser_settings_url: `${origin}/settings`,
      browser_sign_up_url: `${origin}/signup`,
    });
    process.env[`E2E_${name}_URL`] = origin;
    process.env[`E2E_${name}_KEYS`] = JSON.stringify([created.publishableKey, created.secretKey]);
    return created;
  };

  const main = await create('ACCOUNT');
  // Applications that ask before they are let in.
  for (const name of ['Ledger', 'Rota']) {
    await register(main, name, { scope: ['openid', 'email'], skip_consent: false });
  }
  await create('ACCOUNT_REQUIRED', { second_factor_policy: 'required' });
  // One where a test turns the ways to prove oneself off.
  await create('ACCOUNT_CLOSING');

  process.env['E2E_ACCOUNT_API_URL'] = engineUrl;
  process.env['E2E_ACCOUNT_ISSUER'] = provider.issuer;
  process.env['E2E_DATABASE_CONTAINER'] = engine.database;
}
