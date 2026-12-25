// A setup in which auth-engine would give the token in the body, and others that do not work.
import { expect, test } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import { alert, env, expectNoToken, notAvailable, record, signIn, unreachable } from './support.js';

for (const [setup, origin] of [
  ['with cookie mode off', 'E2E_COOKIE_OFF_URL'],
  ['with the proxy not trusted', 'E2E_UNTRUSTED_URL'],
] as const) {
  test(`${setup}, nobody is signed in and no token reaches the page`, async ({ page, context }) => {
    const received = record(page);
    await signIn(page, 'ada@example.com', undefined, env(origin));

    await expect(alert(page)).toHaveText(notAvailable);
    await expectNoToken(page, await received());
    expect(await context.cookies()).toEqual([]);
  });
}

test('the Session that was started and not handed over is ended', async ({ page }) => {
  await signIn(page, 'ada@example.com', undefined, env('E2E_COOKIE_OFF_URL'));
  await expect(alert(page)).toHaveText(notAvailable);

  const sessions = await sessionsOf(
    env('E2E_AUTH_ENGINE_URL'),
    env('E2E_COOKIE_OFF_SECRET_KEY'),
    env('E2E_COOKIE_OFF_USER_ID'),
  );
  expect(sessions.count).toBe(0);
});

test('an auth-engine that cannot be reached is said so', async ({ page }) => {
  await page.goto(`${env('E2E_UNREACHABLE_URL')}/login`);
  await expect(alert(page)).toHaveText(unreachable);

  await signIn(page, 'ada@example.com', undefined, env('E2E_UNREACHABLE_URL'));
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).not.toHaveAttribute(
    'aria-disabled',
  );
  await expect(alert(page)).toHaveText(unreachable);
});

test('an auth-engine that cannot be reached is not "signed out"', async ({ request }) => {
  // Sent by hand: the browser takes no __Host- cookie that a test writes for http.
  const response = await request.get(`${env('E2E_UNREACHABLE_URL')}/account`, {
    headers: { cookie: '__Host-auth_engine_session=st_1' },
    maxRedirects: 0,
  });

  expect(response.status()).toBe(500);
});

test('a step that this library does not know is told so, and is not signed in', async ({
  page,
  context,
}) => {
  // No release of auth-engine asks for one, so it is answered for.
  await page.route('**/auth-engine/v1/sessions', (route) =>
    route.fulfill({
      status: 200,
      json: { pending_sign_in_token: 'psi_1', expires_at: 'later', requires: 'something_new' },
    }),
  );
  await signIn(page, 'ada@example.com');

  await expect(page.getByRole('status')).toHaveText(
    'This account needs a step that is not supported here yet',
  );
  await expect(page.getByRole('status')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveCount(0);
  expect(await context.cookies()).toEqual([]);

  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByLabel('Email')).toBeVisible();
});
