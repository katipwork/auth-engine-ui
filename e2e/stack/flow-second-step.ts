// The Tenants of the tests of the second step in Browser Flows. Every test makes a User of its
// own, with the Secret Key.
import { randomBytes } from 'node:crypto';
import { brandName } from './flows.js';
import { createTenant } from './tenants.js';

const thaiTenantName = 'ร้านใบชาคัดมือจากดอยสูง';

type Created = Awaited<ReturnType<typeof createTenant>>;

export async function setupFlowSecondStep(
  engine: { url: string; instanceCredential: string; senderUrl: string },
  oneHost: (created: Created, log: string, env?: Record<string, string>) => Promise<string>,
) {
  const phones = {
    identifier_kinds: ['email', 'phone'] as ('email' | 'phone')[],
    sms_allowed_prefixes: ['+66'],
    email_sender: 'http' as const,
    http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
  };
  const tenants = {
    // A Second Factor for every account, who may also be sent a code.
    FLOW_SECOND: [
      { second_factor_policy: 'required', email_code_sign_in: 'enabled', ...phones },
      'second-step',
    ],
    // Phone numbers only, and a Second Factor.
    FLOW_PHONE: [
      {
        second_factor_policy: 'required',
        ...phones,
        identifier_kinds: ['phone'],
      },
      'second-phone',
    ],
    // And a phone number.
    FLOW_BOTH: [
      { second_factor_policy: 'required', required_identifier_kinds: ['phone'], ...phones },
      'both',
    ],
    // An email address, of people who have a number only.
    FLOW_NEEDS_EMAIL: [{ required_identifier_kinds: ['email'], ...phones }, 'needs-email'],
    // Of a Recovery. Its tests change its configuration, one at a time, and set it back.
    FLOW_RECOVERY: [{ second_factor_policy: 'required', ...phones }, 'recovery'],
    // One whose Second Factor a test turns off.
    FLOW_CLOSING: [{ second_factor_policy: 'required' }, 'second-closing'],
    // A name that is long in an otpauth address, since every Thai letter is nine characters there.
    FLOW_THAI: [{ second_factor_policy: 'required', default_language: 'th' }, 'second-thai'],
  } as const;

  for (const [name, [configuration, log]] of Object.entries(tenants)) {
    const created = await createTenant(
      engine.url,
      engine.instanceCredential,
      { session_cookie: 'enabled', ...(configuration as object) },
      name === 'FLOW_THAI' ? thaiTenantName : undefined,
    );
    await created.limit({
      rate_limits: {
        browser_flow_by_client_address: 5000,
        sign_in_by_client_address: 1000,
        sign_in_code_by_client_address: 1000,
        sms_by_client_address: 1000,
        verification_by_client_address: 1000,
        new_code_by_client_address: 1000,
      },
    });
    process.env[`E2E_${name}_KEYS`] = JSON.stringify([created.publishableKey, created.secretKey]);
    process.env[`E2E_${name}_URL`] = await oneHost(created, log, {
      EXAMPLE_DEFAULT_COUNTRY: 'TH',
      ...(name === 'FLOW_THAI' ? { EXAMPLE_APP_NAME: brandName } : {}),
    });
  }
}
