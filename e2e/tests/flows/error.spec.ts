import { expect } from '@playwright/test';
import { alert, env } from '../support.js';
import { test } from './support.js';

for (const [code, words] of [
  ['flow_not_found', 'This page has expired. Start again'],
  ['redirect_url_not_allowed', 'We cannot send you back to that address after signing in'],
  [
    'login_challenge_not_found',
    'The request to sign in has expired. Go back to the application you came from and try again',
  ],
  ['rate_limited', 'Too many tries. Wait a little and try again'],
  ['<b>new</b>', 'That did not work. Try again'],
] as const) {
  test(`the page for errors says what ${code} means`, async ({ page }) => {
    const query = `error=${encodeURIComponent(code)}`;
    const response = await page.goto(`${env('E2E_FLOWS_URL')}/error?${query}`);

    expect(response!.headers()['cache-control']).toContain('no-store');
    await expect(alert(page)).toHaveText(words);
    await expect(page.getByRole('link', { name: 'Start again' })).toHaveAttribute(
      'href',
      `/v1/tenants/${env('E2E_FLOWS_TENANT')}/browser/sign-in?language=en`,
    );
  });
}

test('auth-engine sends a return address that is not allowed there', async ({ page }) => {
  const begin = `${env('E2E_FLOWS_URL')}/v1/tenants/${env('E2E_FLOWS_TENANT')}/browser/sign-in`;
  await page.goto(`${begin}?return_to=${encodeURIComponent('https://elsewhere.example/')}`);

  await expect(alert(page)).toHaveText('We cannot send you back to that address after signing in');
});
