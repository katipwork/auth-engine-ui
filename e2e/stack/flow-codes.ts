// The Tenants of the tests of codes and links in Browser Flows.
import { randomBytes } from 'node:crypto';
import { flowProjects } from './flows.js';
import { createTenant } from './tenants.js';

/** The Users with an email address, of each project. Every one is sent one code a minute. */
const codeUsers = [
  'code',
  'again',
  'spaced',
  'other',
  'same',
  'link',
  'elsewhere',
  'here',
  'reset',
  'used',
  'light',
  'resend',
  'keyboard',
  'guesses',
  'linked',
];
/** The numbers of each project that has an account. */
export const codeNumbers = {
  flows: { sms: '+66812345678', typed: '+66812340101' },
  'flows-no-js': { sms: '+66812340201', typed: '+66812340202' },
} as const;

type Created = Awaited<ReturnType<typeof createTenant>>;

export async function setupFlowCodes(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  const sender = {
    email_sender: 'http',
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  } as const;
  const tenant = async (configuration: Partial<Parameters<typeof createTenant>[2]>) => {
    const created = await createTenant(engine.url, engine.instanceCredential, {
      session_cookie: 'enabled',
      ...configuration,
    });
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        sign_in_by_client_address: 1000,
        sms_by_client_address: 1000,
        sign_in_code_by_client_address: 1000,
        reset_request_by_client_address: 1000,
        reset_token_by_client_address: 1000,
      },
    });
    return created;
  };

  const codes = await tenant({
    identifier_kinds: ['email', 'phone'],
    email_code_sign_in: 'enabled',
    sms_allowed_prefixes: ['+66'],
    ...sender,
  });
  for (const project of flowProjects) {
    for (const name of codeUsers) {
      await codes.createUser(`${name}-${project}@example.com`, 'correct horse battery staple');
    }
    for (const number of Object.values(codeNumbers[project as keyof typeof codeNumbers])) {
      await codes.createPhoneUser(number);
    }
  }
  const phoneOnly = await tenant({
    identifier_kinds: ['phone'],
    sms_allowed_prefixes: ['+66'],
    ...sender,
  });
  await phoneOnly.createPhoneUser('+66812340004');
  // Also one that may send no SMS.
  const noSms = await tenant({
    default_language: 'th',
    identifier_kinds: ['phone'],
    sms_allowed_prefixes: ['+66'],
    ...sender,
  });
  await noSms.limit({ sms_daily_cap: 0 });
  // Offers codes by email and has nothing to send them with.
  const unsent = await tenant({ email_code_sign_in: 'enabled' });

  // Guards asking for a code with Turnstile, whose widget no page shows yet.
  const guarded = await tenant({ email_code_sign_in: 'enabled', ...sender });
  await guarded.configure({
    captcha: { secret_key: 'browser-tests', operations: ['sign_in_code'] },
  });

  const codesOrigin = await oneHost(codes, 'codes', { EXAMPLE_DEFAULT_COUNTRY: 'TH' });
  // A forgotten password too, whose notice every way has to say.
  await codes.configure({ browser_password_reset_url: `${codesOrigin}/forgot-password` });

  Object.assign(process.env, {
    E2E_FLOWS_GUARDED_URL: await oneHost(guarded, 'guarded'),
    E2E_FLOWS_CODES_URL: codesOrigin,
    E2E_FLOWS_PHONE_URL: await oneHost(phoneOnly, 'phone'),
    E2E_FLOWS_NO_SMS_URL: await oneHost(noSms, 'no-sms'),
    E2E_FLOWS_UNSENT_URL: await oneHost(unsent, 'unsent'),
  });
}

/** A Sign-in Provider. */
export async function addProvider(url: string, secretKey: string) {
  const response = await fetch(`${url}/v1/admin/tenant/configuration/sign-in-providers/google`, {
    method: 'PUT',
    headers: { 'X-Auth-Engine-Key': secretKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: 'browser-tests', client_secret: 'browser-tests' }),
  });
  if (!response.ok) throw new Error(`Adding a provider: ${response.status}`);
}
