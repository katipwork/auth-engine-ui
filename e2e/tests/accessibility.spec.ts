import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { alert, env, password, wrongCredentials, targetSize } from './support.js';

const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze()).violations;

for (const theme of ['light', 'dark']) {
  test(`the card passes the accessibility check in ${theme}`, async ({ page }) => {
    // Without the fade from one theme to the other, which a check could catch halfway.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login');
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    expect(await violations(page)).toEqual([]);

    await page.getByLabel('Email').fill('ada@example.com');
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(alert(page)).toHaveText(wrongCredentials);
    expect(await violations(page)).toEqual([]);
  });
}

test('an empty or partial field has its words under it', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByLabel('Email');
  const secret = page.getByLabel('Password', { exact: true });
  await email.fill('ada');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAccessibleDescription('Enter a full email, such as ada@example.com');
  await expect(secret).toHaveAccessibleDescription('Enter your password');
  expect(await violations(page)).toEqual([]);

  await email.fill('ada@example.com');
  await expect(email).not.toHaveAttribute('aria-invalid');
});

test('the whole flow works with the keyboard alone', async ({ page }) => {
  await page.goto('/login');
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });
  const secret = page.getByLabel('Password', { exact: true });
  await expect(submit).toBeEnabled();

  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type('ada@example.com');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Forgot password?' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(secret).toBeFocused();
  await page.keyboard.type('wrong');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: wrongCredentials })).toBeVisible();
  await expect(secret).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(secret).toHaveAttribute('type', 'text');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(password);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(submit).toBeFocused();
  await page.keyboard.press('Space');

  await expect(page).toHaveURL('/account');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/login');
});

test('the card is at most 420px wide, and fills a narrow container without a border', async ({
  page,
}) => {
  await page.goto('/login');
  const card = page.locator('.ae-card');
  await expect(card).toHaveCSS('border-top-width', '1px');
  await expect(card).toHaveCSS('border-top-left-radius', '14px');
  expect((await card.boundingBox())!.width).toBe(420);
  await expect(page.getByLabel('Email')).toHaveCSS('height', '48px');

  // The container narrows, and the window stays as wide as it was.
  await page.locator('.ae-root').evaluate((root) => {
    root.parentElement!.style.width = '390px';
  });
  await expect(card).toHaveCSS('border-top-width', '0px');
  expect((await card.boundingBox())!.width).toBe(390);
});

test('the language of the Tenant is used, and passes the check', async ({ page }) => {
  await page.goto(`${env('E2E_THAI_URL')}/login`);

  await expect(page.locator('.ae-root')).toHaveAttribute('lang', 'th');
  await page.getByLabel('อีเมล').fill('ada@example.com');
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await expect(alert(page)).toHaveText('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  expect(await violations(page)).toEqual([]);
});
