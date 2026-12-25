import { expect, test } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import { alert, env, expectNoToken, record, signIn, wrongCredentials } from './support.js';

test('a person signs in, a server component knows them, and they sign out', async ({
  page,
  context,
}) => {
  const received = record(page);
  await signIn(page, 'ada@example.com');

  await expect(page).toHaveURL('/account');
  await expect(page.getByText(`Signed in as ${env('E2E_USER_ID')}`)).toBeVisible();
  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({
    name: '__Host-auth_engine_session',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });
  await expectNoToken(page, await received());

  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page).toHaveURL('/login');
  expect(await context.cookies()).toEqual([]);
  await page.goto('/account');
  await expect(page).toHaveURL('/login');
});

test('a Session that was ended elsewhere signs the person out', async ({ page }) => {
  await signIn(page, 'grace@example.com');
  await expect(page).toHaveURL('/account');

  const sessions = await sessionsOf(
    env('E2E_AUTH_ENGINE_URL'),
    env('E2E_SECRET_KEY'),
    env('E2E_GRACE_ID'),
  );
  await sessions.endAll();
  await page.reload();

  await expect(page).toHaveURL('/login');
});

test('a wrong password and a wrong email have one message', async ({ page }) => {
  await signIn(page, 'ada@example.com', 'not her password');
  await expect(alert(page)).toHaveText(wrongCredentials);
  await expect(page).toHaveURL('/login');

  await signIn(page, 'nobody@example.com');
  await expect(alert(page)).toHaveText(wrongCredentials);
});

test('the address of auth-engine and the key are not in the page', async ({ page, request }) => {
  const received = record(page);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  const payload = await (await request.get('/login', { headers: { RSC: '1' } })).text();

  for (const text of [await received(), payload]) {
    expect(text).not.toContain(env('E2E_PUBLISHABLE_KEY'));
    expect(text).not.toContain(new URL(env('E2E_AUTH_ENGINE_URL')).host);
  }
});
