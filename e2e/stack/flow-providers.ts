// The Tenants of the tests of Sign-in Providers. They stand on the set-up of the tests of
// sign-out, whose auth-engine has the public URL that a provider sends a person back to.
import { randomBytes } from 'node:crypto';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { startAuthEngine } from './docker.js';
import { listsTraits, setTraits } from './flow-traits.js';
import { turnstileSiteKey } from './flow-turnstile.js';
import { freePort } from './processes.js';
import { clientSecret, startProvider } from './provider.js';
import type { setupSignOut } from './sign-out.js';
import { turnstileSecrets } from './siteverify.js';

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;
type Provider = Awaited<ReturnType<typeof setupSignOut>>;

/**
 * Between the server of an application and auth-engine, leaving of the ways of a flow only the
 * providers and "Cancel": a Tenant cannot be set up to have no other way.
 */
async function startProvidersOnly(engineUrl: string) {
  const server = createServer((incoming, outgoing) => {
    const forwarded = request(
      `${engineUrl}${incoming.url}`,
      { method: incoming.method, headers: incoming.headers },
      (response) => {
        let body = '';
        response.on('data', (chunk: Buffer) => (body += chunk.toString()));
        response.on('end', () => {
          if (/\/browser\/flows\/flw_/.test(incoming.url!) && response.statusCode === 200) {
            const flow = JSON.parse(body) as { methods: { method: string }[] };
            flow.methods = flow.methods.filter(({ method }) =>
              ['provider', 'cancel'].includes(method),
            );
            body = JSON.stringify(flow);
          }
          const headers = { ...response.headers };
          delete headers['content-length'];
          delete headers['transfer-encoding'];
          outgoing.writeHead(response.statusCode!, headers);
          outgoing.end(body);
        });
      },
    );
    forwarded.on('error', () => outgoing.destroy());
    incoming.pipe(forwarded);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export async function setupFlowProviders(
  engine: Engine,
  onStop: (stop: () => Promise<unknown>) => void,
  { engineUrl, tenant, register, site }: Provider,
  { projects: flowProjects, password }: { projects: string[]; password: string },
) {
  const provider = await startProvider(engine.gatewayAddress);
  onStop(provider.stop);
  await engine.reachThisMachine(engineUrl, provider.port);
  // Where nothing answers.
  const gone = `http://127.0.0.1:${await freePort()}`;

  const sender = {
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  };
  const oidc = (issuer = provider.issuer, secret = clientSecret) => ({
    client_id: 'browser-tests',
    client_secret: secret,
    issuer,
  });
  const app = { client_id: 'browser-tests', client_secret: 'browser-tests' };

  const create = async (
    name: string,
    providers: Record<string, object>,
    configuration: object = {},
    env: Record<string, string> = {},
  ) => {
    const created = await tenant({ ...sender, ...configuration });
    for (const [of, body] of Object.entries(providers)) {
      const url = `${engineUrl}/v1/admin/tenant/configuration/sign-in-providers/${of}`;
      const response = await fetch(url, {
        method: 'PUT',
        headers: { 'X-Auth-Engine-Key': created.secretKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`Adding ${of}: ${await response.text()}`);
    }
    await created.limit({
      rate_limits: {
        social_sign_in_by_client_address: 1000,
        social_exchange_by_client_address: 1000,
        registration_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
      },
    });
    const origin = await site(created, 'everything', {
      EXAMPLE_PROVIDERS: JSON.stringify({ line: { label: 'LINE', icon: '/logo.svg' } }),
      EXAMPLE_DEFAULT_COUNTRY: 'TH',
      ...env,
    });
    await created.configure({ browser_sign_up_url: `${origin}/signup` });
    process.env[`E2E_PROVIDERS_${name}_URL`] = origin;
    process.env[`E2E_PROVIDERS_${name}_KEYS`] = JSON.stringify([
      created.publishableKey,
      created.secretKey,
    ]);
    return created;
  };

  const main = await create('MAIN', {
    google: app,
    github: app,
    line: oidc(),
    'staff-sso': oidc(),
  });
  await register(main, 'Portal', { scope: ['openid', 'email'], skip_consent: false });
  await create('WRONG', {
    line: oidc(),
    broken: oidc(provider.issuer, 'not the secret that the provider knows'),
    gone: oidc(gone),
  });
  await create('UNLINKED', { line: oidc() }, { link_by_email: 'disabled' });
  await create('CLOSED', { line: oidc() }, { sign_up: 'closed' });
  // Those that a test closes while a person is at the provider, one for each project.
  await create('CLOSING', { line: oidc() }, { link_by_email: 'disabled' });
  await create('CLOSING_NO_JS', { line: oidc() }, { link_by_email: 'disabled' });
  await create('SECOND', { line: oidc() }, { second_factor_policy: 'required' });
  await create(
    'IDENTIFIER',
    { line: oidc() },
    {
      identifier_kinds: ['email', 'phone'],
      required_identifier_kinds: ['phone'],
      sms_allowed_prefixes: ['+66'],
    },
  );
  // Required Traits, asked for at sign-in of those who lack them.
  const owing = await create('TRAITS', { line: oidc() });
  await register(owing, 'Archive', { scope: ['openid', 'email'] });
  // Made while the Tenant requires nothing: two for each project.
  for (const project of flowProjects) {
    for (const name of ['owed', 'settled']) {
      process.env[`E2E_OWING_${name}_${project}`] = await owing.createUser(
        `${name}-${project}@example.com`,
        password,
      );
    }
  }
  if (listsTraits) {
    const text = { type: 'string' };
    await setTraits(
      engineUrl,
      owing.secretKey,
      {
        first_name: { ...text, title: 'First name', pattern: '[A-Z]' },
        birthdate: { ...text, format: 'date', title: 'Date of birth' },
      },
      ['first_name', 'birthdate'],
    );
    await owing.configure({ required_traits_at_sign_in: 'enabled' });
  }
  const only = await startProvidersOnly(engineUrl);
  onStop(only.stop);
  await create('ONLY', { google: app, line: oidc() }, {}, { AUTH_ENGINE_URL: only.url });
  // An application that orders some of the buttons, for a Tenant whose pages are Thai.
  await create(
    'ORDER',
    { google: app, github: app, line: oidc(), 'staff-sso': oidc() },
    { default_language: 'th' },
    { EXAMPLE_PROVIDERS: JSON.stringify({ 'staff-sso': {}, line: { label: 'LINE' } }) },
  );
  // Those that guard every operation that can be guarded, in an application that names the site
  // key and in one that does not.
  for (const [name, env] of [
    ['GUARDED', { EXAMPLE_TURNSTILE_SITE_KEY: turnstileSiteKey }],
    ['GUARDED_NO_KEY', {}],
  ] as const) {
    const guarded = await create(name, { line: oidc() }, { email_code_sign_in: 'enabled' }, env);
    await guarded.configure({
      captcha: {
        secret_key: turnstileSecrets.good,
        operations: ['sign_in_code', 'registration', 'new_code', 'reset_request'],
      },
    });
  }

  process.env['E2E_PROVIDERS_ISSUER'] = provider.issuer;
  process.env['E2E_PROVIDERS_API_URL'] = engineUrl;
}
