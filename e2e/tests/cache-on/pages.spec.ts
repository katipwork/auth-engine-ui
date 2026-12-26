// The pages in the example application built with Cache Components on, against the same released
// auth-engine: every page once and the ways in that differ, with a script and without one. Without
// one, what React streams stays hidden unless the stylesheet of the library shows it.
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { env, message, record, expectNoToken } from '../support.js';
import { hasScript, password, ready, submit, submitButton, test } from '../flows/support.js';

const site = () => env('E2E_CACHE_URL');
const application = () => env('E2E_CONSENT_APP_URL');
const sessionCookie = '__Host-auth_engine_session';
const chosen = 'a password chosen anew';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const email = (page: Page) => page.getByLabel('Email');
const account = (page: Page) => page.getByRole('heading', { name: 'Your account' });
const inside = (page: Page) => page.getByRole('heading', { name: 'Inside' });
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;

/** A User of a test's own, made as the backend of the Tenant would. */
async function user(body: object = { password }) {
  const address = newEmail();
  const response = await fetch(`${env('E2E_CACHE_API_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env('E2E_CACHE_SECRET_KEY'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: address, ...body }),
  });
  expect(response.status).toBe(201);
  return address;
}

/**
 * The card is where a page that arrived whole has it: in the middle of the window. What waits for
 * it, if it were still shown, would push it a window down.
 */
async function inPlace(page: Page) {
  await expect(page.locator('.ae-waiting:visible')).toHaveCount(0);
  const card = await page.locator('.ae-card').boundingBox();
  const { height } = page.viewportSize()!;
  expect(Math.abs(card!.y + card!.height / 2 - height / 2)).toBeLessThan(2);
}

async function begin(page: Page, info: TestInfo, path = '/login', secret = true) {
  await page.goto(`${site()}${path}`);
  await expect(page).toHaveURL(new RegExp(`${path}\\?flow=flw_`));
  await expect(page.locator('.ae-card')).toBeVisible();
  // Only a field for a password shows that a script has taken over.
  if (secret) await ready(page, info);
}

/** Waits until the script has taken over a form that a Server Action answers. */
async function hydrated(page: Page, info: TestInfo) {
  await page.waitForLoadState('load');
  if (!hasScript(info)) return;
  await page.waitForFunction(() => {
    const form = document.querySelector('form:has(.ae-root)');
    return !form || Object.keys(form).some((key) => key.startsWith('__react'));
  });
}

test('a person signs in with a password, and nothing of it is kept', async ({
  page,
  context,
}, info) => {
  const address = await user();
  const received = record(page);
  await begin(page, info);
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await inPlace(page);
  await expect(page.locator('.ae-sign-in[lang="en"]')).toBeVisible();

  // The page that holds a flow: what is prerendered says nothing of it, and it is not stored.
  const answer = await page.request.get(page.url());
  expect(answer.status()).toBe(200);
  expect(answer.headers()['cache-control']).toContain('no-store');
  const [shell, streamed] = (await answer.text()).split('<div hidden id="S:');
  expect(streamed).toContain(flow);
  expect(shell).not.toContain('csrf_token');

  await submit(page, address);
  await expect(account(page)).toBeVisible();
  const session = (await context.cookies()).find(({ name }) => name === sessionCookie)!.value;
  await expectNoToken(page, await received());

  // Nor is anything of a request, or a key, in a file of the build.
  const build = fileURLToPath(
    new URL('../../../apps/example/.next-cache-components/', import.meta.url),
  );
  const files = await readdir(build, { recursive: true, withFileTypes: true });
  const secrets = [flow, session, env('E2E_CACHE_PUBLISHABLE_KEY'), env('E2E_CACHE_SECRET_KEY')];
  let read = 0;
  for (const file of files.filter((entry) => entry.isFile())) {
    const path = join(file.parentPath, file.name);
    // A server that is stopped or started meanwhile may take its own files away.
    const text = await readFile(path, 'utf8').catch(() => '');
    for (const secret of secrets) expect(text.includes(secret), path).toBe(false);
    read += 1;
  }
  expect(read).toBeGreaterThan(100);

  await button(page, 'Sign out').click();
  await expect(submitButton(page)).toBeVisible();
});

test('the page of the application that needs somebody signed in sends nobody else on', async ({
  page,
}) => {
  await page.goto(`${site()}/account`);
  // Without a script, two refreshes of a second each: to the sign-in page, and to auth-engine.
  await expect(page).toHaveURL(/\/login\?flow=flw_/, { timeout: 15_000 });
  await expect(submitButton(page)).toBeVisible();
});

test('a wrong password is said at a form that keeps the address', async ({ page }, info) => {
  const address = await user();
  await begin(page, info);
  await submit(page, address, 'not the password');

  await expect(page.locator('.ae-alert')).toHaveText('The email or password is not right');
  await expect(email(page)).toHaveValue(address);
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await inPlace(page);
});

test('a person signs in with a code sent by email', async ({ page }, info) => {
  const address = await user();
  await begin(page, info);
  await link(page, 'Get a code by email instead').click();
  await expect(button(page, 'Send code')).toBeVisible();
  await email(page).fill(address);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await page.getByLabel('Code').fill((await message(address)).code!);
  await button(page, 'Confirm').click();

  await expect(account(page)).toBeVisible();
});

test('a person signs up, and confirms the address', async ({ page }, info) => {
  const address = newEmail();
  await begin(page, info, '/signup');
  await inPlace(page);
  await email(page).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Create account').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await page.getByLabel('Code').fill((await message(address)).code!);
  await button(page, 'Confirm and go on').click();

  await expect(account(page)).toBeVisible();
});

test('a forgotten password is replaced', async ({ page }, info) => {
  const address = await user();
  await begin(page, info, '/forgot-password', false);
  await inPlace(page);
  await email(page).fill(address);
  await button(page, 'Send link').click();
  await expect(heading(page)).toHaveText('Check your email');
  await page.goto((await message(address)).link!);
  await expect(page).toHaveURL(/\/forgot-password\?flow=flw_/);
  await ready(page, info);
  await page.getByLabel('New password', { exact: true }).fill(chosen);
  await button(page, 'Save password').click();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await ready(page, info);
  await submit(page, address, chosen);
  await expect(account(page)).toBeVisible();
});

test('an invited person chooses a first password', async ({ page }, info) => {
  const address = await user({ invite: true });
  await page.goto((await message(address)).link!);
  await expect(page).toHaveURL(/\/invitation\?flow=flw_/);
  await ready(page, info);
  await inPlace(page);
  await page.getByLabel('Password', { exact: true }).fill(chosen);
  await button(page, 'Set password').click();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
});

test('consent is asked, and signing out from the other application', async ({ page }, info) => {
  const address = await user();
  const enter = `${application()}/enter?client=Cached&scope=openid+email`;
  await page.goto(enter);
  await expect(submitButton(page)).toBeVisible();
  await ready(page, info);
  await submit(page, address);
  await expect(heading(page)).toHaveText('Cached wants to use your account');
  await inPlace(page);
  await hydrated(page, info);
  await expect(page.locator('.ae-card .ae-choices')).toBeVisible();
  await page.getByRole('checkbox', { name: /Remember this/ }).check();
  await button(page, 'Allow').click();
  await expect(inside(page)).toBeVisible();

  // Remembered: the page sends the browser on by itself.
  await page.goto(enter);
  await expect(inside(page)).toBeVisible();

  await page.goto(`${application()}/leave?client=Cached`);
  await expect(heading(page)).toHaveText('Sign out everywhere?');
  await inPlace(page);
  await expect(page.locator('.ae-card .ae-choices')).toBeVisible();
  await hydrated(page, info);
  await button(page, 'Sign out').click();
  await expect(page).toHaveURL(`${application()}/left?state=left`);
});

test('pages with words and one way on are read, with the focus on the heading', async ({
  page,
}) => {
  for (const path of [
    '/error?error=rate_limited',
    '/login?flow=flw_unknown',
    '/consent',
    '/logout',
    '/invitation',
  ]) {
    await page.goto(`${site()}${path}`);
    await expect(heading(page), path).toBeVisible();
    await expect(heading(page), path).toBeFocused();
    await expect(heading(page), path).toHaveAccessibleDescription(/\S/);
    await inPlace(page);
  }
});

test('the card alone is shown in a page of the application', async ({ page }, info) => {
  await begin(page, info);
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${site()}/card?flow=${flow}`);

  await expect(submitButton(page)).toBeVisible();
});

test('a Suspense and a loading.tsx of the application around it hide nothing', async ({ page }) => {
  await page.goto(`${site()}/held`);

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${site()}/held?flow=${flow}`);
  await expect(submitButton(page)).toBeVisible();
});

test('a link made with next/link begins no flow until it is followed', async ({ page }, info) => {
  const began: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/browser/sign-')) began.push(request.url());
  });
  await page.goto(`${site()}/held?flow=flw_unknown`);
  await link(page, 'To sign in').hover();
  await link(page, 'To sign up').hover();
  // Long enough for what a link fetches ahead to arrive.
  await page.waitForLoadState('networkidle');
  expect(began).toEqual([]);

  await link(page, 'To sign in').click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await expect(submitButton(page)).toBeVisible();
  await ready(page, info);
  expect(began).toHaveLength(1);
});

/** Loads the page of a flow again, with what `change` does to the answer. */
async function reload(
  page: Page,
  info: TestInfo,
  change: (answer: { body: string; headers: Record<string, string> }) => void,
) {
  await begin(page, info);
  await page.route('**/login?*', async (route) => {
    const response = await route.fetch();
    const answer = { body: await response.text(), headers: response.headers() };
    change(answer);
    await route.fulfill({ response, ...answer });
  });
  await page.reload();
}

test('a strict style-src leaves the page as it is', async ({ page }, info) => {
  const refused: string[] = [];
  page.on('console', (entry) => {
    if (/Content Security Policy.*style/.test(entry.text())) refused.push(entry.text());
  });
  await reload(page, info, ({ headers }) => {
    headers['content-security-policy'] =
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'; img-src 'self'";
  });
  await ready(page, info);

  await expect(submitButton(page)).toBeVisible();
  await inPlace(page);
  expect(refused).toEqual([]);
});

test('the rule of Tailwind CSS for what is hidden does not win', async ({ page }, info) => {
  // As its preflight has it, in the layers that it declares, ahead of every other stylesheet.
  const preflight =
    '<style>@layer theme, base, components, utilities; @layer base ' +
    "{ [hidden]:where(:not([hidden='until-found'])) { display: none !important; } }</style>";
  await reload(page, info, (answer) => {
    answer.body = answer.body.replace('<head>', `<head>${preflight}`);
  });
  await ready(page, info);

  await expect(submitButton(page)).toBeVisible();
  await inPlace(page);
});
