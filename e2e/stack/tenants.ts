// Tenants, their keys and their Users, made through the Management API and the Admin API.

const call = async (method: string, url: string, headers: Record<string, string>, body: object) => {
  const response = await fetch(url, {
    method,
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as Record<string, string>;
};

export async function createTenant(
  url: string,
  instanceCredential: string,
  configuration: {
    session_cookie: 'enabled' | 'disabled';
    default_language?: 'en' | 'th';
  },
) {
  const operator = { Authorization: `Bearer ${instanceCredential}` };
  const tenants = `${url}/v1/management/tenants`;
  const tenant = await call('POST', tenants, operator, { name: 'Browser tests' });
  const key = async (kind: 'publishable' | 'secret') =>
    (await call('POST', `${tenants}/${tenant['id']}/keys`, operator, { name: kind, kind }))[
      'value'
    ]!;
  const publishableKey = await key('publishable');
  const admin = { 'X-Auth-Engine-Key': await key('secret') };
  await call('PATCH', `${url}/v1/admin/tenant/configuration`, admin, {
    ...configuration,
    allowed_urls: ['http://localhost'],
  });

  return {
    publishableKey,
    async createUser(email: string, password: string) {
      return (await call('POST', `${url}/v1/admin/users`, admin, { email, password }))['id']!;
    },
  };
}
