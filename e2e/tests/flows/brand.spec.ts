// The logo and the name of the application, above the heading.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { brandName, longBrandName } from '../../stack/flows.js';
import { env, targetSize } from '../support.js';
import { begin, flowId, hasScript } from './support.js';

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

const loaded = (page: Page) =>
  expect
    .poll(() => page.locator('.ae-logo').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

/**
 * A flow that has begun on the pages the Tenant names, shown by an application that has a name and
 * a logo, on another port of the same host.
 */
async function branded(page: Page, info: TestInfo, application = 'E2E_BRAND_URL') {
  await begin(page, info, env('E2E_FLOWS_LOCAL_URL'));
  return `${env(application)}/login?flow=${flowId(page)}`;
}

for (const theme of ['light', 'dark']) {
  test(`the logo and then the name stand above the heading in ${theme}`, async ({ page }, info) => {
    // Without the fade from one theme to the other, which a check could catch halfway.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(await branded(page, info));
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    await loaded(page);

    // As given: not read as HTML.
    const name = page.getByText(brandName, { exact: true });
    await expect(name).toBeVisible();
    await expect(page.locator('.ae-logo')).toHaveAttribute('alt', '');
    const logo = await box(page, '.ae-logo');
    const text = (await name.boundingBox())!;
    const heading = await box(page, '.ae-heading');
    const card = await box(page, '.ae-card');
    expect(logo.height).toBe(44);
    expect(logo.y + logo.height).toBeLessThanOrEqual(text.y);
    expect(text.y + text.height).toBeLessThanOrEqual(heading.y);
    for (const part of [logo, text]) {
      expect(part.x + part.width / 2).toBeCloseTo(card.x + card.width / 2, 0);
    }
    if (!hasScript(info)) return;
    expect(
      (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze()).violations,
    ).toEqual([]);
  });
}

test('with neither given, the header holds the heading and its line only', async ({
  page,
}, info) => {
  await begin(page, info);

  await expect(page.locator('.ae-header > *')).toHaveCount(2);
  await expect(page.locator('.ae-card img')).toHaveCount(0);
});

test('nothing moves when the logo arrives', async ({ page }, info) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  const address = await branded(page, info);
  await page.route('**/logo.svg', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.ae-heading')).toHaveCSS('text-align', 'center');
  const before = await box(page, '.ae-heading');

  arrive();
  await loaded(page);

  expect(await box(page, '.ae-heading')).toEqual(before);
});

test('a long name wraps and a wide logo shrinks in a window of 320px', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(await branded(page, info, 'E2E_LONG_BRAND_URL'));
  await loaded(page);

  const name = page.getByText(longBrandName, { exact: true });
  const card = await box(page, '.ae-card');
  for (const part of [(await name.boundingBox())!, await box(page, '.ae-logo')]) {
    expect(part.x).toBeGreaterThanOrEqual(card.x);
    expect(part.x + part.width).toBeLessThanOrEqual(card.x + card.width);
  }
  // More than one line.
  expect((await name.boundingBox())!.height).toBeGreaterThan(48);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
