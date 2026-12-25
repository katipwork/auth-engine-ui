// Starts everything the browser tests need, and returns what stops it again.
import { settle, startAuthEngine } from './docker.js';
import { freePort, startExample, startProxy } from './processes.js';
import { createTenant } from './tenants.js';

export const password = 'correct horse battery staple';
export const brandName = 'Tea <b>House</b> & Co';
export const longBrandName = 'Extraordinarily'.repeat(6);

export default async function setup() {
  const stops: (() => Promise<unknown>)[] = [];
  const stop = async () => {
    await settle(stops.splice(0));
  };

  try {
    const engine = await startAuthEngine();
    stops.push(engine.stop);

    const tenant = async (configuration: Parameters<typeof createTenant>[2]) => {
      const created = await createTenant(engine.url, engine.instanceCredential, configuration);
      const users: Record<string, string> = {};
      for (const name of ['ada', 'grace']) {
        users[name] = await created.createUser(`${name}@example.com`, password);
      }
      return { ...created, users };
    };
    const cookieMode = await tenant({ session_cookie: 'enabled' });
    const noCookie = await tenant({ session_cookie: 'disabled' });
    // Of its own, so that its wrong passwords make nobody else wait.
    const limited = await tenant({ session_cookie: 'enabled' });
    const thai = await tenant({ session_cookie: 'enabled', default_language: 'th' });
    const forged = await tenant({ session_cookie: 'enabled' });
    const secondFactor = await tenant({
      session_cookie: 'enabled',
      second_factor_policy: 'required',
    });

    const app = async (
      url: string,
      publishableKey: string,
      { trust = true, env = {} }: { trust?: boolean; env?: Record<string, string> } = {},
    ) => {
      const server = await startExample({
        AUTH_ENGINE_URL: url,
        AUTH_ENGINE_PUBLISHABLE_KEY: publishableKey,
        AUTH_ENGINE_TRUST_FORWARDED_FOR: `${trust}`,
        ...env,
      });
      stops.push(server.stop);
      const proxy = await startProxy(server.port);
      stops.push(proxy.stop);
      return { origin: `http://localhost:${proxy.port}`, direct: server.port };
    };

    const main = await app(engine.url, cookieMode.publishableKey);
    process.env['E2E_URL'] = main.origin;
    const apps = {
      E2E_COOKIE_OFF_URL: await app(engine.url, noCookie.publishableKey),
      E2E_UNTRUSTED_URL: await app(engine.untrustingUrl, cookieMode.publishableKey),
      E2E_LIMITED_URL: await app(engine.url, limited.publishableKey),
      E2E_THAI_URL: await app(engine.url, thai.publishableKey),
      // Told of no proxy, and reached without one.
      E2E_NO_PROXY_URL: await app(engine.url, forged.publishableKey, { trust: false }),
      E2E_BRAND_URL: await app(engine.url, cookieMode.publishableKey, {
        env: { EXAMPLE_APP_NAME: brandName, EXAMPLE_LOGO: '/logo.svg' },
      }),
      // One long word, and a picture far wider than the card.
      E2E_LONG_BRAND_URL: await app(engine.url, cookieMode.publishableKey, {
        env: { EXAMPLE_APP_NAME: longBrandName, EXAMPLE_LOGO: '/logo-wide.svg' },
      }),
      E2E_SECOND_FACTOR_URL: await app(engine.url, secondFactor.publishableKey),
      E2E_UNREACHABLE_URL: await app(
        `http://127.0.0.1:${await freePort()}`,
        cookieMode.publishableKey,
      ),
    };
    for (const [name, { origin }] of Object.entries(apps)) process.env[name] = origin;
    process.env['E2E_DIRECT_PORT'] = `${main.direct}`;
    process.env['E2E_LIMITED_DIRECT_PORT'] = `${apps.E2E_LIMITED_URL.direct}`;
    process.env['E2E_NO_PROXY_PORT'] = `${apps.E2E_NO_PROXY_URL.direct}`;
    process.env['E2E_USER_ID'] = cookieMode.users['ada']!;
    process.env['E2E_GRACE_ID'] = cookieMode.users['grace']!;
    process.env['E2E_SECRET_KEY'] = cookieMode.secretKey;
    process.env['E2E_COOKIE_OFF_SECRET_KEY'] = noCookie.secretKey;
    process.env['E2E_COOKIE_OFF_USER_ID'] = noCookie.users['ada']!;
    process.env['E2E_PUBLISHABLE_KEY'] = cookieMode.publishableKey;
    process.env['E2E_AUTH_ENGINE_URL'] = engine.url;
    return stop;
  } catch (error) {
    await stop().catch(console.error);
    throw error;
  }
}
