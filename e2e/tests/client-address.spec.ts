// Twenty wrong passwords from one client address are free, and then that address waits. What a
// client writes in X-Forwarded-For must not become that address.
import { expect, test } from '@playwright/test';
import { alert, env, password, raw, signIn } from './support.js';

/** A wrong password for an address of its own, so that only the client address is counted. */
const guess = (port: number | string, forged: string) =>
  raw(port, '/auth-engine/v1/sessions', {
    headers: { 'x-forwarded-for': forged },
    body: { email: `guess-${forged}@example.com`, password: 'guess' },
  });

const attempts = async (port: number | string, network = '203.0.113') => {
  const statuses: number[] = [];
  for (let attempt = 1; attempt <= 24; attempt += 1) {
    statuses.push((await guess(port, `${network}.${attempt}`)).status);
  }
  return statuses;
};

test('behind the documented proxy, a forged address does not get round the wait', async ({
  page,
}) => {
  const origin = env('E2E_LIMITED_URL');

  const statuses = await attempts(new URL(origin).port);

  expect(statuses.slice(0, 20)).toEqual(Array(20).fill(401));
  expect(statuses.at(-1)).toBe(429);
  // And the person at that address is told to wait, the right password or not.
  await signIn(page, 'ada@example.com', password, origin);
  await expect(alert(page)).toHaveText(
    /^Too many tries\. You can try again in \d+ (second|minute)s?$/,
  );
});

test('without a proxy and told of none, no address a client wrote is passed on', async () => {
  const statuses = await attempts(env('E2E_NO_PROXY_PORT'));

  expect(statuses.at(-1)).toBe(429);
});

// Why the proxy has to be there. Next.js writes the address of the connection into
// X-Forwarded-For only when a request has none, so a route cannot tell what a client wrote.
test('told of a proxy that is not there, the route passes on what a client wrote', async () => {
  const statuses = await attempts(env('E2E_LIMITED_DIRECT_PORT'), '198.51.100');

  expect(statuses).toEqual(Array(24).fill(401));
});
