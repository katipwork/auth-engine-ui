// The Tenants and applications of the browser tests. A later step of a flow adds what it
// needs here: a Tenant, its Users and, where it needs other options, an application.
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { startAuthEngine } from './docker.js';
import { setupCacheComponents } from './cache-components.js';
import { setupConsent } from './consent.js';
import { setupFlowAccount } from './flow-account.js';
import { addProvider, setupFlowCodes } from './flow-codes.js';
import { setupFlowProviders } from './flow-providers.js';
import { setupFlowSecondStep } from './flow-second-step.js';
import { setupFlowSettings } from './flow-settings.js';
import { setupFlowSignUp, setupSignUpForApplication } from './flow-sign-up.js';
import { setupFlowTraits } from './flow-traits.js';
import { setupFlowTurnstile } from './flow-turnstile.js';
import { freePort, startExample, startGate, startProxy } from './processes.js';
import { createTenant } from './tenants.js';
import { setupPasswordFlows } from './password-flows.js';
import { setupSignOut } from './sign-out.js';

export const password = 'correct horse battery staple';
export const brandName = 'Tea <b>House</b> & Co';
export const longBrandName = 'Extraordinarily'.repeat(6);
/** The projects of Playwright that run the tests of flows. Each has Users of its own. */
export const flowProjects = ['flows'];
const flowUsers = ['ada', 'wrong', 'wait', 'keyboard'];

type Engine = Awaited<ReturnType<typeof startAuthEngine>>;
type Stop = () => Promise<unknown>;

export async function setupFlows(engine: Engine, onStop: (stop: Stop) => void) {
  const enginePort = Number(new URL(engine.url).port);
  // What the servers of the applications write, by the name of the application.
  const logs = await mkdtemp(join(tmpdir(), 'ae-ui-e2e-'));
  onStop(() => rm(logs, { recursive: true, force: true }));

  const tenant = async (configuration: Partial<Parameters<typeof createTenant>[2]> = {}) => {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      ...configuration,
    });
    const users: Record<string, string> = {};
    for (const project of flowProjects) {
      for (const name of flowUsers) {
        const user = `${name}-${project}`;
        users[user] = await created.createUser(`${user}@example.com`, password);
      }
    }
    // Every test begins flows and guesses from one address, more often than a person would.
    await created.limit({
      rate_limits: { browser_flow_by_client_address: 5000, sign_in_by_client_address: 1000 },
    });
    return { ...created, users };
  };
  type Tenant = Awaited<ReturnType<typeof tenant>>;

  const example = async (
    created: Omit<Tenant, 'users'>,
    url: string,
    env: Record<string, string> = {},
    command?: 'dev',
  ) => {
    const { E2E_LOG: log, ...rest } = env;
    const server = await startExample(
      {
        AUTH_ENGINE_URL: url,
        AUTH_ENGINE_PUBLISHABLE_KEY: created.publishableKey,
        AUTH_ENGINE_TENANT_ID: created.id,
        ...rest,
      },
      log && join(logs, log),
      command,
    );
    onStop(server.stop);
    return server.port;
  };

  // `browser_sign_in_url` and the rest name the application, so flows are turned on once its
  // address is known.
  const flowsOn = (created: Omit<Tenant, 'users'>, origin: string) =>
    created.configure({
      browser_flows: 'enabled',
      browser_sign_in_url: `${origin}/login`,
      browser_default_return_url: `${origin}/account`,
      browser_error_url: `${origin}/error`,
    });

  /** As in production: the pages and `/v1/` on one host, divided by a proxy. */
  const oneHost = async (
    created: Omit<Tenant, 'users'>,
    log: string,
    env: Record<string, string> = {},
  ) => {
    const port = await example(created, engine.url, { E2E_LOG: log, ...env });
    const proxy = await startProxy(port, enginePort);
    onStop(proxy.stop);
    const origin = `http://localhost:${proxy.port}`;
    await flowsOn(created, origin);
    return origin;
  };

  /** With `browserUrl`: the pages and auth-engine on two ports of localhost. */
  const twoPorts = async (created: Tenant, url: string, env: Record<string, string> = {}) => {
    const port = await example(created, url, {
      AUTH_ENGINE_BROWSER_URL: `http://localhost:${enginePort}`,
      ...env,
    });
    const proxy = await startProxy(port);
    onStop(proxy.stop);
    return `http://localhost:${proxy.port}`;
  };

  /** In development: `next dev`, which rewrites `/v1/` to auth-engine, and no proxy. */
  const devRewrite = async (created: Tenant) => {
    const env = { AUTH_ENGINE_DEV_PROXY: engine.url };
    const origin = `http://localhost:${await example(created, engine.url, env, 'dev')}`;
    await flowsOn(created, origin);
    return origin;
  };

  // With a second way.
  const main = await tenant({
    email_code_sign_in: 'enabled',
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  });
  // With a provider that cannot be started: this auth-engine has no public URL.
  const unstarted = await tenant();
  await addProvider(engine.url, unstarted.secretKey);
  const local = await tenant();
  const localOrigin = await twoPorts(local, engine.url, { E2E_LOG: 'local' });
  await flowsOn(local, localOrigin);
  // The same Tenant, in an application whose server can be cut off from auth-engine.
  const gate = await startGate(enginePort);
  onStop(gate.stop);
  const gatedOrigin = await twoPorts(local, `http://127.0.0.1:${gate.port}`);
  // And one whose server auth-engine does not trust as a proxy.
  const untrustedOrigin = await twoPorts(local, engine.untrustingUrl);
  const noCookie = await tenant({ session_cookie: 'disabled' });
  // A Tenant of its own: its wrong passwords are counted for one address.
  const address = await createTenant(engine.url, engine.instanceCredential, {
    session_cookie: 'enabled',
  });
  process.env['E2E_ADDRESS_URL'] = await oneHost(address, 'address');
  // Set up for flows in every way but that they are not turned on.
  const off = await tenant();

  await setupPasswordFlows({
    engine,
    tenant,
    oneHost,
    devRewrite,
    local: { tenant: local, origin: localOrigin },
  });
  await setupFlowCodes(engine, oneHost);
  await setupFlowSecondStep(engine, oneHost);
  await setupFlowSignUp(engine, oneHost);
  await setupFlowTraits(engine, oneHost);
  await setupFlowSettings(engine, oneHost);
  await setupFlowTurnstile(engine, oneHost);

  const provider = await setupSignOut(engine, onStop, { projects: flowProjects, password });
  await setupConsent(engine, onStop, provider);
  await setupSignUpForApplication(engine, provider);
  await setupFlowProviders(engine, onStop, provider, { projects: flowProjects, password });
  await setupCacheComponents(engine, provider);
  await setupFlowAccount(engine, onStop, provider);

  const mainOrigin = await oneHost(main, 'main');
  Object.assign(process.env, {
    // For the tests of the tokens, which begin no flow.
    E2E_URL: mainOrigin,
    E2E_FLOWS_PUBLISHABLE_KEY: main.publishableKey,
    // The pages of `local`, which these show with a name and a logo.
    E2E_BRAND_URL: await twoPorts(local, engine.url, {
      EXAMPLE_APP_NAME: brandName,
      EXAMPLE_LOGO: '/logo.svg',
    }),
    // One long word, and a picture far wider than the card.
    E2E_LONG_BRAND_URL: await twoPorts(local, engine.url, {
      EXAMPLE_APP_NAME: longBrandName,
      EXAMPLE_LOGO: '/logo-wide.svg',
    }),
    E2E_FLOWS_LOGS: logs,
    E2E_FLOWS_URL: mainOrigin,
    E2E_FLOWS_TENANT: main.id,
    E2E_FLOWS_USERS: JSON.stringify(main.users),
    E2E_FLOWS_SECRET_KEY: main.secretKey,
    E2E_PROVIDERS_UNSTARTED_URL: await oneHost(unstarted, 'unstarted'),
    E2E_FLOWS_LOCAL_URL: localOrigin,
    E2E_FLOWS_LOCAL_USERS: JSON.stringify(local.users),
    E2E_FLOWS_GATED_URL: gatedOrigin,
    E2E_FLOWS_UNTRUSTED_URL: untrustedOrigin,
    E2E_FLOWS_GATE_URL: `http://127.0.0.1:${gate.port}`,
    E2E_FLOWS_OFF_URL: await twoPorts(off, engine.url, { E2E_LOG: 'off' }),
    // A `tenantId` that has the shape of one and names no Tenant.
    E2E_FLOWS_WRONG_TENANT_URL: await twoPorts(off, engine.url, {
      AUTH_ENGINE_TENANT_ID: 'tnt_00000000000000000000000000',
      E2E_LOG: 'wrong-tenant',
    }),
    E2E_FLOWS_NO_COOKIE_URL: await twoPorts(noCookie, engine.url),
    E2E_FLOWS_UNREACHABLE_URL: await twoPorts(main, `http://127.0.0.1:${await freePort()}`),
  });
}
