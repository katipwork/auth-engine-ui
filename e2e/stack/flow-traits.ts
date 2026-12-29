// The Tenants of the tests of the fields of Traits: their schemas, and the Sign-in Providers and
// words that the tests need. auth-engine lists the fields from 0.6.0 on.
import { randomBytes } from 'node:crypto';
import { release } from './docker.js';
import { addProvider } from './flow-codes.js';
import { createTenant } from './tenants.js';

type Created = Awaited<ReturnType<typeof createTenant>>;

const [major, minor] = release.split('.').map(Number);
/** Whether this auth-engine lists the fields of Traits, and asks for them at sign-in. */
export const listsTraits = major! > 0 || minor! >= 6;

type Property = Record<string, unknown>;

/** Sets a Traits Schema of which a person manages every property. */
export async function setTraits(
  url: string,
  secretKey: string,
  properties: Record<string, Property>,
  required: string[] = [],
) {
  const response = await fetch(`${url}/v1/admin/tenant/traits-schema`, {
    method: 'PUT',
    headers: { 'X-Auth-Engine-Key': secretKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      // In this order on the page, whatever their names.
      schema: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(properties).map(([name, property], at) => [
            name,
            { ...property, 'x-order': at + 1 },
          ]),
        ),
        required,
      },
      user_managed: Object.keys(properties),
    }),
  });
  if (!response.ok) throw new Error(`Setting a Traits Schema: ${await response.text()}`);
}

const text = { type: 'string' };

/** One of each kind of field. */
export const kinds: Record<string, Property> = {
  nickname: { ...text, description: 'What we call you', minLength: 2, maxLength: 5 },
  // Not anchored, so that no browser judges it and auth-engine does.
  member_code: { ...text, pattern: '[0-9]' },
  handle: { ...text, title: 'Handle', pattern: '^[a-z]+$' },
  work_email: { ...text, format: 'email' },
  website: { ...text, format: 'uri' },
  seen_at: { ...text, format: 'date-time' },
  born: { ...text, format: 'date', title: 'Birthday' },
  age: { type: 'integer', minimum: 13, maximum: 120 },
  weight: { type: 'number', minimum: 1, multipleOf: 0.5 },
  shirt_size: {
    ...text,
    enum: ['S', 'M', 'L'],
    default: 'M',
    description: 'For the member gift',
  },
  newsletter: { type: 'boolean', default: true, title: 'Send me <b>news</b>' },
  has_pet: { type: 'boolean', title: 'Do you have a pet?' },
  terms: { type: 'boolean', const: true, title: 'I accept the terms' },
};

export const words = {
  nickname: { label: { en: 'Nick name', th: 'ชื่อเล่น' } },
  shirt_size: {
    label: 'ไซซ์เสื้อ',
    description: { th: 'สำหรับของขวัญสมาชิก' },
    choices: { S: { en: 'Small', th: 'เล็ก' } },
  },
  // Its schema has no description.
  member_code: { description: { en: 'Printed on your card', th: 'พิมพ์อยู่บนบัตรของคุณ' } },
};

export async function setupFlowTraits(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  const tenants = {
    // Nothing is said of these in the application.
    NAMES: {
      log: 'traits-names',
      properties: {
        first_name: { ...text, title: 'First name' },
        last_name: text,
        birthdate: { ...text, format: 'date', title: 'Date of birth' },
      },
      required: ['first_name', 'last_name'],
      env: {},
    },
    KINDS: {
      log: 'traits-kinds',
      properties: kinds,
      required: ['has_pet', 'terms'],
      env: { EXAMPLE_TRAITS: JSON.stringify(words) },
    },
    // A required list, which no form can carry. With a provider, which needs none.
    LIST: {
      log: 'traits-list',
      properties: { tags: { type: 'array', items: text } },
      required: ['tags'],
      env: {},
    },
  };

  for (const [name, { log, properties, required, env }] of Object.entries(tenants)) {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      identifier_kinds: ['email', 'phone'],
      email_code_sign_in: 'enabled',
      sms_allowed_prefixes: ['+66'],
      email_sender: 'http',
      http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        registration_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
        sms_by_client_address: 1000,
      },
    });
    await setTraits(engine.url, created.secretKey, properties, required);
    if (name === 'LIST') await addProvider(engine.url, created.secretKey);
    const origin = await oneHost(created, log, { EXAMPLE_DEFAULT_COUNTRY: 'TH', ...env });
    await created.configure({ browser_sign_up_url: `${origin}/signup` });
    process.env[`E2E_TRAITS_${name}_URL`] = origin;
    process.env[`E2E_TRAITS_${name}_TENANT`] = created.id;
    process.env[`E2E_TRAITS_${name}_KEY`] = created.secretKey;
  }
  process.env['E2E_TRAITS_API_URL'] = engine.url;
}
