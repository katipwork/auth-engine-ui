// Tenants, their keys and their Users, made through the Management API and the Admin API.

const call = async (
  method: string,
  url: string,
  headers: Record<string, string>,
  body?: object,
) => {
  const response = await fetch(url, {
    method,
    headers: { ...headers, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
  }
  return (response.status === 204 ? {} : await response.json()) as Record<string, string>;
};

export async function createTenant(
  url: string,
  instanceCredential: string,
  configuration: {
    session_cookie: 'enabled' | 'disabled';
    browser_flows?: 'enabled';
    default_language?: 'en' | 'th';
    second_factor_policy?: 'required';
    email_code_sign_in?: 'enabled';
    identifier_kinds?: ('email' | 'phone')[];
    required_identifier_kinds?: ('email' | 'phone')[];
    sign_up?: 'closed';
    enumeration_protection?: 'disabled';
    sms_allowed_prefixes?: string[];
    email_sender?: 'http';
    http_sender?: { url: string; secret: string };
  },
  tenantName = 'Browser tests',
) {
  const operator = { Authorization: `Bearer ${instanceCredential}` };
  const tenants = `${url}/v1/management/tenants`;
  const tenant = await call('POST', tenants, operator, { name: tenantName });
  const key = async (kind: 'publishable' | 'secret') =>
    (await call('POST', `${tenants}/${tenant['id']}/keys`, operator, { name: kind, kind }))[
      'value'
    ]!;
  const publishableKey = await key('publishable');
  const admin = { 'X-Auth-Engine-Key': await key('secret') };
  const configure = (change: object) =>
    call('PATCH', `${url}/v1/admin/tenant/configuration`, admin, change);
  await configure({ ...configuration, allowed_urls: ['http://localhost'] });

  return {
    id: tenant['id']!,
    publishableKey,
    secretKey: admin['X-Auth-Engine-Key'],
    async createUser(email: string, password: string) {
      return (await call('POST', `${url}/v1/admin/users`, admin, { email, password }))['id']!;
    },
    async createPhoneUser(phone: string) {
      return (await call('POST', `${url}/v1/admin/users`, admin, { phone }))['id']!;
    },
    configure,
    async limit(limits: { sms_daily_cap?: number; rate_limits?: Record<string, number> }) {
      await call('PATCH', `${tenants}/${tenant['id']}/limits`, operator, limits);
    },
  };
}

/** The Sessions of a User that still work, as the backend of the Tenant sees them. */
export async function sessionsOf(url: string, secretKey: string, userId: string) {
  const admin = { 'X-Auth-Engine-Key': secretKey };
  const list = `${url}/v1/admin/users/${userId}/sessions`;
  return {
    count: ((await call('GET', list, admin)) as unknown as { sessions: unknown[] }).sessions.length,
    endAll: () => call('DELETE', list, admin),
  };
}
