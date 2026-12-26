// The Tenants and applications of the tests of the sign-out page: Tenants that are OAuth2
// providers, the application on another origin that signs in through them, and this site.
import { startClientApp } from './client-app.js';
import type { startAuthEngine } from './docker.js';
import { freePort, startExample, startGate, startProxy } from './processes.js';
import { createTenant } from './tenants.js';

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;

export async function setupSignOut(
  engine: Engine,
  onStop: (stop: () => Promise<unknown>) => void,
  { projects, password }: { projects: string[]; password: string },
) {
  // The provider is at another host than the pages: 127.0.0.1, and they are on localhost.
  const enginePort = await freePort();
  const engineUrl = await engine.servePublic(enginePort);
  const other = await startClientApp();
  onStop(other.stop);
  const gate = await startGate(enginePort);
  onStop(gate.stop);

  const tenant = async (configuration: object = {}) => {
    const created = await createTenant(engineUrl, engine.instanceCredential, {
      session_cookie: 'enabled',
      ...configuration,
    });
    for (const project of projects) {
      for (const name of ['ada', 'grace']) {
        await created.createUser(`${name}-${project}@example.com`, password);
      }
    }
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        sign_in_by_client_address: 1000,
        reset_request_by_client_address: 1000,
        reset_token_by_client_address: 1000,
        oauth2_authorize_by_client_address: 5000,
        oauth2_challenge_by_client_address: 1000,
        sms_by_client_address: 1000,
      },
    });
    return created;
  };
  type Tenant = Awaited<ReturnType<typeof tenant>>;

  /** `registration` is what differs from a Client that asks for no consent. */
  const register = async (
    created: Tenant,
    name: string,
    registration: { redirectUri?: string; scope?: string[]; skip_consent?: boolean } = {},
  ) => {
    const { redirectUri = `${other.origin}/callback`, ...rest } = registration;
    const response = await fetch(`${engineUrl}/v1/admin/oauth2/clients`, {
      method: 'POST',
      headers: { 'X-Auth-Engine-Key': created.secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: name,
        redirect_uris: [redirectUri],
        post_logout_redirect_uris: [`${other.origin}/left`],
        scope: ['openid'],
        skip_consent: true,
        ...rest,
      }),
    });
    if (!response.ok) throw new Error(`Registering ${name}: ${await response.text()}`);
    const client = (await response.json()) as { client_id: string; client_secret: string };
    other.clients.set(name, {
      issuer: `${engineUrl}/v1/tenants/${created.id}`,
      id: client.client_id,
      secret: client.client_secret,
    });
    return client;
  };

  /** This site of one Tenant: its pages and `/v1/` on one host, and the Tenant told of them. */
  const site = async (created: Tenant, signOut: string, env: Record<string, string> = {}) => {
    const port = await startExample({
      // Through the gate, so that a test can cut the server off for one request.
      AUTH_ENGINE_URL: `http://127.0.0.1:${gate.port}`,
      AUTH_ENGINE_PUBLISHABLE_KEY: created.publishableKey,
      AUTH_ENGINE_TENANT_ID: created.id,
      AUTH_ENGINE_TRUST_FORWARDED_FOR: 'true',
      EXAMPLE_APP_NAME: 'Tea House',
      EXAMPLE_SIGN_OUT: signOut,
      ...env,
    });
    onStop(port.stop);
    const proxy = await startProxy(port.port, enginePort);
    onStop(proxy.stop);
    const origin = `http://localhost:${proxy.port}`;
    await created.configure({
      browser_flows: 'enabled',
      browser_sign_in_url: `${origin}/flows/login`,
      browser_default_return_url: `${origin}/flows/account`,
      browser_error_url: `${origin}/flows/error`,
      oauth2_provider: 'enabled',
      // Reached by the Clients that do not skip consent.
      oauth2_consent_url: `${origin}/flows/consent`,
      oauth2_logout_url: `${origin}/flows/logout`,
    });
    return origin;
  };

  // Everything is signed out of, but for one application.
  const some = await tenant();
  await register(some, 'Forum');
  const { client_id: shop } = await register(some, 'Shop');
  // Every application signs out of itself only.
  const all = await tenant();
  await register(all, 'Blog');

  Object.assign(process.env, {
    E2E_SIGN_OUT_URL: await site(some, JSON.stringify({ clients: { [shop]: 'application' } })),
    E2E_SIGN_OUT_APPLICATION_URL: await site(all, 'application'),
    E2E_SIGN_OUT_OTHER_URL: other.origin,
    E2E_SIGN_OUT_ISSUER_URL: engineUrl,
    E2E_SIGN_OUT_GATE_URL: `http://127.0.0.1:${gate.port}`,
  });
  // For the tests of consent, which need the same kind of Tenant, application and site.
  return { engineUrl, other, tenant, register, site };
}
