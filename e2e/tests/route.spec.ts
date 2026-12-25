import { expect, test } from '@playwright/test';
import { env, password, raw } from './support.js';

const credentials = { email: 'ada@example.com', password };

const refused = [
  '/auth-engine/v1/admin/users',
  '/auth-engine/v1/admin/tenant',
  '/auth-engine/v1/management/tenants',
  '/auth-engine/v1/users/usr_1',
  '/auth-engine/v1/session',
  '/auth-engine/v1%2Fsessions',
  '/auth-engine/v1%252Fsessions',
  '/auth-engine/v1%5Csessions',
  '/auth-engine/v1/sessions%2F..%2Fadmin%2Fusers',
  '/auth-engine/v1/sessions/../admin/users',
  '/auth-engine/v1/sessions/%2e%2e/admin/users',
  '/auth-engine/v1/%252e%252e/sessions',
  '/auth-engine/v1/..%2Fadmin/users',
  '/auth-engine/http://evil.test/v1/sessions',
  '/auth-engine/http%3A%2F%2Fevil.test%2Fv1%2Fsessions',
  '/auth-engine//evil.test/v1/sessions',
  '/auth-engine/%2F%2Fevil.test/v1/sessions',
  '/auth-engine/@evil.test/v1/sessions',
];

for (const path of refused) {
  test(`the route refuses ${path}`, async () => {
    const response = await raw(env('E2E_DIRECT_PORT'), path, { body: credentials });

    // 308 is Next.js tidying slashes before the route is reached.
    expect([404, 308]).toContain(response.status);
    expect(response.headers['set-cookie']).toBeUndefined();
  });
}

test('the path it does forward signs in, and the token is in the cookie only', async () => {
  const response = await raw(env('E2E_DIRECT_PORT'), '/auth-engine/v1/sessions', {
    body: credentials,
  });

  expect(response.status).toBe(201);
  expect(response.headers['set-cookie']).toHaveLength(1);
  expect(Object.keys(JSON.parse(response.body) as object)).toEqual(['user_id']);
});

test('a request from another site is refused', async () => {
  const response = await raw(env('E2E_DIRECT_PORT'), '/auth-engine/v1/sessions', {
    headers: { origin: 'http://evil.test' },
    body: credentials,
  });

  expect(response.status).toBe(403);
});
