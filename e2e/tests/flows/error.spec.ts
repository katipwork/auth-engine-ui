import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import { alert, env, targetSize } from '../support.js';
import { begin, submit, test, userOf } from './support.js';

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

test('somebody who is signed in is told nothing of signing in, and goes on', async ({
  page,
}, info) => {
  await begin(page);
  await submit(page, userOf('ada', info));
  const account = page.getByRole('heading', { name: 'Your account' });
  await expect(account).toBeVisible();
  const heading = page.getByRole('heading', { level: 1 });
  const onward = page.getByRole('link', { name: 'Go to this site', exact: true });

  for (const [code, words] of [
    ['redirect_url_not_allowed', 'We cannot send you back to that address'],
    ['rate_limited', 'Too many tries. Wait a little and try again'],
    ['flow_not_found', 'This page has expired. Open it again from where you came'],
  ] as const) {
    await page.goto(`${env('E2E_FLOWS_URL')}/error?error=${code}`);
    await expect(alert(page)).toHaveText(words);
    await expect(page.getByText('You are not signed in yet')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Start again' })).toHaveCount(0);
    await expect(onward).toBeVisible();
  }
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription(/This page has expired/);

  await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
    const results = await new AxeBuilder({ page })
      .options(targetSize)
      .include('.ae-root')
      .analyze();
    expect(results.violations).toEqual([]);
  }

  // By auth-engine, which signs nobody in again.
  await onward.click();
  await expect(account).toBeVisible();
});
