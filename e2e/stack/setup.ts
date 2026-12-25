// Starts everything the browser tests need, and returns what stops it again.
import { startAuthEngine } from './docker.js';
import { freePort, startExample, startProxy } from './processes.js';
import { createTenant } from './tenants.js';

export const password = 'correct horse battery staple';

export default async function setup() {
  const stops: (() => Promise<unknown>)[] = [];
  const stop = async () => {
    for (const one of stops.splice(0).reverse()) await one();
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
    const cookie = await tenant({ session_cookie: 'enabled' });
    const noCookie = await tenant({ session_cookie: 'disabled' });
    // Of its own, so that its wrong passwords make nobody else wait.
    const limited = await tenant({ session_cookie: 'enabled' });
    const thai = await tenant({ session_cookie: 'enabled', default_language: 'th' });

    const app = async (url: string, publishableKey: string, port?: number) => {
      const server = await startExample({
        AUTH_ENGINE_URL: url,
        AUTH_ENGINE_PUBLISHABLE_KEY: publishableKey,
        AUTH_ENGINE_TRUST_FORWARDED_FOR: 'true',
      });
      stops.push(server.stop);
      const proxy = await startProxy(server.port, port);
      stops.push(proxy.stop);
      return { origin: `http://localhost:${proxy.port}`, direct: server.port };
    };

    const main = await app(engine.url, cookie.publishableKey, 3100);
    const apps = {
      E2E_COOKIE_OFF_URL: await app(engine.url, noCookie.publishableKey),
      E2E_UNTRUSTED_URL: await app(engine.untrustingUrl, cookie.publishableKey),
      E2E_LIMITED_URL: await app(engine.url, limited.publishableKey),
      E2E_THAI_URL: await app(engine.url, thai.publishableKey),
      E2E_UNREACHABLE_URL: await app(`http://127.0.0.1:${await freePort()}`, cookie.publishableKey),
    };
    for (const [name, { origin }] of Object.entries(apps)) process.env[name] = origin;
    process.env['E2E_DIRECT_PORT'] = `${main.direct}`;
    process.env['E2E_USER_ID'] = cookie.users['ada']!;
    process.env['E2E_PUBLISHABLE_KEY'] = cookie.publishableKey;
    process.env['E2E_AUTH_ENGINE_URL'] = engine.url;
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}
