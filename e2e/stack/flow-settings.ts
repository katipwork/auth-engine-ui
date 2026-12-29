// The Tenants of the tests of the setting-flow, which auth-engine has from 0.7.0 on. Each test
// makes Users of its own.
import { randomBytes } from 'node:crypto';
import { release } from './docker.js';
import { kinds, setTraits, words } from './flow-traits.js';
import { createTenant } from './tenants.js';

type Created = Awaited<ReturnType<typeof createTenant>>;

const [major, minor] = release.split('.').map(Number);
export const listsSettings = major! > 0 || minor! >= 7;

const text = { type: 'string' };
const names = {
  first_name: { ...text, title: 'First name' },
  last_name: { ...text, title: 'Last name' },
  birthdate: { ...text, format: 'date', title: 'Date of birth' },
};

export async function setupFlowSettings(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  if (!listsSettings) return;
  const tenants = {
    // Nothing is said of these in the application.
    NAMES: { properties: names, required: ['first_name', 'last_name'], env: {} },
    KINDS: {
      properties: kinds,
      required: ['has_pet', 'terms'],
      env: { EXAMPLE_TRAITS: JSON.stringify(words) },
    },
    REQUIRED: {
      properties: { nickname: text, born: { ...text, format: 'date' } },
      required: ['nickname', 'born'],
      env: {},
    },
    // Whose schema a test changes, each its own.
    CHOICES: { properties: names, required: [], env: {} },
    HIDDEN: { properties: names, required: [], env: {} },
    // No Traits Schema: there is nothing to change.
    NONE: { properties: undefined, required: [], env: {} },
  };

  for (const [name, { properties, required, env }] of Object.entries(tenants)) {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      identifier_kinds: ['email', 'phone'],
      sms_allowed_prefixes: ['+66'],
      // So that a test can give a User a phone number beside the email address.
      email_sender: 'http',
      http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        sign_in_by_client_address: 1000,
        sms_by_client_address: 1000,
      },
    });
    if (properties) await setTraits(engine.url, created.secretKey, properties, required);
    const log = `settings-${name.toLowerCase()}`;
    const origin = await oneHost(created, log, env);
    await created.configure({ browser_settings_url: `${origin}/settings` });
    process.env[`E2E_SETTINGS_${name}_URL`] = origin;
    process.env[`E2E_SETTINGS_${name}_TENANT`] = created.id;
    process.env[`E2E_SETTINGS_${name}_KEY`] = created.secretKey;
    process.env[`E2E_SETTINGS_${name}_PUBLISHABLE_KEY`] = created.publishableKey;
  }
}
