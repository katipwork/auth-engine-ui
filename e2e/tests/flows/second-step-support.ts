// What the tests of the second step and of a Recovery do and look at.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Tenant } from '../second-factor.js';
import { env, targetSize } from '../support.js';
import { submit } from './support.js';

export const sessionCookie = '__Host-auth_engine_session';

export const originOf = (tenant: Tenant) => env(`E2E_${tenant}_URL`);
export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true });
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const codeField = (page: Page) => page.getByLabel('6-digit code');
export const cookieNames = async (page: Page) =>
  (await page.context().cookies()).map(({ name }) => name);

/** Fails when the page scrolls sideways in a window of 320px. */
export async function fits(page: Page) {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: size.height });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

/**
 * That the screen fits in 320px and, in both themes, passes axe, which is a script of the page and
 * so runs only where the page takes one.
 */
export async function axe(page: Page) {
  await fits(page);
  await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
    const results = await new AxeBuilder({ page })
      .options(targetSize)
      .include('.ae-root')
      .analyze();
    expect(results.violations).toEqual([]);
  }
}

/** A form that the script has taken over says for itself what is missing in it. */
export async function ready(page: Page) {
  await expect(page.locator('form[novalidate]').first()).toBeVisible();
}

export async function screen(page: Page, name: string) {
  await expect(heading(page, name)).toBeVisible();
  await ready(page);
}

/** From the password to whatever the account is asked for next. */
export async function signInTo(page: Page, tenant: Tenant, email: string) {
  await page.goto(`${originOf(tenant)}/login`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, email);
}

export async function confirm(page: Page, code: string, field = codeField(page)) {
  await field.fill(code);
  await button(page, 'Confirm').click();
}

export const secretOf = (page: Page) => page.locator('.ae-secret').textContent() as Promise<string>;
export const codesOf = (page: Page) => page.locator('.ae-codes li').allTextContents();

export async function signedIn(page: Page, tenant: Tenant) {
  await expect(page).toHaveURL(`${originOf(tenant)}/account`);
  expect(await cookieNames(page)).toContain(sessionCookie);
}

/** The server said so of the page that is shown. */
export async function expectNotStored(page: Page) {
  const response = await page.reload();
  expect(response!.headers()['cache-control']).toContain('no-store');
}

export const logOf = (application: string) =>
  readFile(join(env('E2E_FLOWS_LOGS'), application), 'utf8');
