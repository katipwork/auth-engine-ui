// The page around the card, the size of the card, and the font.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { newUser } from '../second-factor.js';
import { alert, env, targetSize } from '../support.js';
import { begin, flowId, hasScript, submit, submitButton, userOf } from './support.js';

const styleOf = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

const scrolls = (page: Page) =>
  page.evaluate(() => ({
    across: document.documentElement.scrollWidth > window.innerWidth,
    down: document.documentElement.scrollHeight > window.innerHeight,
  }));

/** The same flow on the page that asks for the card only. */
async function beginCard(page: Page, info: TestInfo) {
  await begin(page, info);
  await page.goto(`${env('E2E_FLOWS_URL')}/card?flow=${flowId(page)}`);
  await expect(submitButton(page)).toBeVisible();
}

const themes = [
  { theme: 'light', scheme: 'dark' },
  { theme: 'dark', scheme: 'light' },
  { theme: 'system', scheme: 'light' },
  { theme: 'system', scheme: 'dark' },
] as const;

test('the page fills the window and has the card in its middle', async ({ page }, info) => {
  await page.setViewportSize({ width: 900, height: 860 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page, info);

  const painted: string[] = [];
  for (const { theme, scheme } of themes) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    // No edge of the browser's own around the colour of the page, and nothing to scroll.
    expect(await page.locator('.ae-page').boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: 900,
      height: 860,
    });
    expect(await scrolls(page)).toEqual({ across: false, down: false });
    painted.push(await styleOf(page, '.ae-page', 'background-color'));
  }
  const [light, dark, systemLight, systemDark] = painted;
  expect(light).not.toBe('rgba(0, 0, 0, 0)');
  expect(dark).not.toBe(light);
  expect([systemLight, systemDark]).toEqual([light, dark]);

  const card = (await page.locator('.ae-card').boundingBox())!;
  expect(Math.abs(card.x + card.width / 2 - 450)).toBeLessThanOrEqual(1);
  expect(Math.abs(card.y + card.height / 2 - 430)).toBeLessThanOrEqual(1);
});

test('a card too tall for the window keeps its distance from the edges', async ({ page }, info) => {
  await page.setViewportSize({ width: 900, height: 300 });
  await begin(page, info);

  const card = (await page.locator('.ae-card').boundingBox())!;
  const whole = (await page.locator('.ae-page').boundingBox())!;
  expect(card.y).toBe(40);
  expect(whole.height).toBeCloseTo(card.height + 80, 0);
  expect(await scrolls(page)).toEqual({ across: false, down: true });
});

test('on a narrow screen the card is the whole window', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await begin(page, info);

  expect(await page.locator('.ae-card').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 780,
  });
  expect(await styleOf(page, '.ae-card', 'border-top-width')).toBe('0px');
  expect(await styleOf(page, '.ae-page', 'background-color')).toBe(
    await styleOf(page, '.ae-card', 'background-color'),
  );
  expect(await scrolls(page)).toEqual({ across: false, down: false });

  await page.setViewportSize({ width: 320, height: 640 });
  expect((await page.locator('.ae-card').boundingBox())!.width).toBe(320);
  expect(await scrolls(page)).toEqual({ across: false, down: false });
});

test('the card is at most 420px wide, and fills a narrow container without a border', async ({
  page,
}, info) => {
  await begin(page, info);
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

test('the layout "card" paints nothing around the card and leaves body alone', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 900, height: 860 });
  await beginCard(page, info);

  await expect(page.locator('.ae-page')).toHaveCount(0);
  expect(await styleOf(page, 'body', 'margin-top')).toBe('8px');
  expect(await styleOf(page, '.ae-sign-in', 'background-color')).toBe('rgba(0, 0, 0, 0)');
  // Under the header of the page, and no taller than the card.
  const header = (await page.locator('header').boundingBox())!;
  const around = (await page.locator('.ae-sign-in').boundingBox())!;
  const card = (await page.locator('.ae-card').boundingBox())!;
  expect(around.y).toBeCloseTo(header.y + header.height, 0);
  expect(around.height).toBeCloseTo(card.height, 0);
});

test('the second step follows the layout "card" too', async ({ page }, info) => {
  const { email } = await newUser('FLOW_SECOND');
  const origin = env('E2E_FLOW_SECOND_URL');
  await begin(page, info, origin);
  await submit(page, email);
  await expect(page.locator('.ae-qr')).toBeVisible();

  await page.goto(`${origin}/card?flow=${flowId(page)}`);

  await expect(page.locator('.ae-qr')).toBeVisible();
  await expect(page.locator('.ae-page')).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS('margin-top', '8px');
});

test('the margin of body comes back on the page after signing in', async ({ page }, info) => {
  await begin(page, info);
  expect(await styleOf(page, 'body', 'margin-top')).toBe('0px');

  await submit(page, userOf('ada', info));

  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
  expect(await styleOf(page, 'body', 'margin-top')).toBe('8px');
});

test("an application's own style for body wins", async ({ page }, info) => {
  // First in the head, so that it does not win by coming last.
  const write = (css: string) =>
    page.evaluate((text) => {
      document.head.insertAdjacentHTML('afterbegin', `<style>${text}</style>`);
    }, css);

  await begin(page, info);
  await write('body { margin: 24px }');
  expect(await styleOf(page, 'body', 'margin-top')).toBe('24px');

  // In a layer of its own, with the line that the README gives.
  await begin(page, info);
  await write('@layer ae-page, base; @layer base { body { margin: 24px } }');
  expect(await styleOf(page, 'body', 'margin-top')).toBe('24px');
});

test('the components have a font of their own, which an application changes', async ({
  page,
}, info) => {
  await begin(page, info);

  const own = '"Noto Sans Thai", "Noto Sans", system-ui, sans-serif';
  for (const selector of ['.ae-card h1', '.ae-card input', '.ae-submit']) {
    expect(await styleOf(page, selector, 'font-family')).toBe(own);
  }

  await page.locator('html').evaluate((html) => {
    html.style.setProperty('--ae-font-family', 'Georgia, serif');
  });
  for (const selector of ['.ae-card h1', '.ae-card input', '.ae-submit']) {
    expect(await styleOf(page, selector, 'font-family')).toBe('Georgia, serif');
  }
});

test('a page in Thai says what is wrong in Thai, and passes the check', async ({ page }, info) => {
  const tenant = env('E2E_FLOWS_TENANT');
  await page.goto(`${env('E2E_FLOWS_URL')}/v1/tenants/${tenant}/browser/sign-in?language=th`);
  await expect(page.locator('.ae-root')).toHaveAttribute('lang', 'th');
  await page.getByLabel('อีเมล').fill('nobody@example.com');
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();

  await expect(alert(page)).toHaveText('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  // axe is a script, and the page without one has the same elements.
  if (!hasScript(info)) return;
  const results = await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze();
  expect(results.violations).toEqual([]);
});
