import {
  expect,
  test as base,
  type BrowserContext,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { password } from '../../stack/flows.js';
import { env } from '../support.js';

export { password };

/**
 * The test of this folder. It fails where a page asked auth-engine for anything otherwise than by
 * posting a form or following a link.
 */
export const test = base.extend<{ formsAndLinksOnly: void }>({
  formsAndLinksOnly: [
    async ({ browser, context }, use) => {
      const asked: string[] = [];
      const watch = (watched: BrowserContext) => {
        watched.on('request', (request) => {
          const script = ['fetch', 'xhr', 'ping', 'websocket'].includes(request.resourceType());
          if (script && new URL(request.url()).pathname.startsWith('/v1/')) {
            asked.push(request.url());
          }
        });
        return watched;
      };
      watch(context);
      // The second browsers that some tests open are watched too.
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => watch(await newContext(options));
      await use();
      browser.newContext = newContext;
      expect(asked, 'asked of auth-engine by a script').toEqual([]);
    },
    { auto: true },
  ],
});

/** The User of this name of the project that runs the test. */
export const userOf = (name: string, info: TestInfo) => `${name}-${info.project.name}@example.com`;

export const userId = (users: string, email: string) =>
  (JSON.parse(env(users)) as Record<string, string>)[email.split('@')[0]!]!;

export const submitButton = (page: Page, name = 'Sign in') =>
  page.getByRole('button', { name, exact: true });

/** Loads the sign-in page, which sends the browser to begin a flow. */
export async function begin(page: Page, origin = env('E2E_FLOWS_URL')) {
  await page.goto(`${origin}/login`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await ready(page);
}

/** Waits until the script has taken over: the button that shows the password is drawn then. */
export async function ready(page: Page) {
  await expect(page.locator('.ae-show')).toBeVisible();
}

/**
 * Waits until the script has taken over a form that a Server Action answers, where there is one:
 * a press before that is posted by the browser itself. The property is one that React puts on what
 * it has taken over.
 */
export async function hydrated(page: Page) {
  await page.waitForLoadState('load');
  await page.waitForFunction(() => {
    const form = document.querySelector('form:has(.ae-root)');
    return !form || Object.keys(form).some((key) => key.startsWith('__react'));
  });
}

export async function submit(page: Page, email: string, secret = password) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await submitButton(page).click();
}

export const flowId = (page: Page) => new URL(page.url()).searchParams.get('flow')!;

/** Waits until the server of an application has written this. */
export async function expectLogged(application: string, text: string) {
  const log = join(env('E2E_FLOWS_LOGS'), application);
  await expect.poll(() => readFile(log, 'utf8').catch(() => '')).toContain(text);
}

/** Fails where the server of an application has written this. */
export async function expectNotLogged(application: string, text: string) {
  const log = await readFile(join(env('E2E_FLOWS_LOGS'), application), 'utf8');
  expect(log).not.toContain(text);
}
