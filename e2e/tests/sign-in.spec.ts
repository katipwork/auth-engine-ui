import { expect, test } from '@playwright/test';
import { password } from '../stack/setup.js';

test('a person signs in, a server component knows them, and they sign out', async ({
  page,
  context,
}) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL('/account');
  await expect(page.getByText(`Signed in as ${process.env['E2E_USER_ID']}`)).toBeVisible();
  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({
    name: '__Host-auth_engine_session',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });

  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page).toHaveURL('/login');
  expect(await context.cookies()).toEqual([]);
  await page.goto('/account');
  await expect(page).toHaveURL('/login');
});
