import { expect, test } from '@playwright/test';

test('the example application serves its page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'auth-engine-ui example' })).toBeVisible();
});
