// The pages in the example application built with Cache Components on, against the same released
// auth-engine: every page once and the ways in that differ.
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { totp } from '../second-factor.js';
import { env, message, record, expectNoToken } from '../support.js';
import { hydrated, password, ready, submit, submitButton, test } from '../flows/support.js';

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
async function user(body: object = { password }, secretKey = 'E2E_CACHE_SECRET_KEY') {
  const address = newEmail();
  const response = await fetch(`${env('E2E_CACHE_API_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env(secretKey),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: address, ...body }),
  });
  expect(response.status).toBe(201);
  return address;
}

/**
 * The card is in the middle of the window. What waits for it, if it were still shown, would push
 * it a window down.
 */
async function inPlace(page: Page) {
  await expect(page.locator('.ae-waiting:visible')).toHaveCount(0);
  const card = (await page.locator('.ae-card').boundingBox())!;
  const { height } = page.viewportSize()!;
  // One that is taller than the window begins below the padding of the page.
  expect(Math.abs(card.y - Math.max(40, (height - card.height) / 2))).toBeLessThan(2);
}

async function begin(page: Page, path = '/login', passwordField = true) {
  await page.goto(`${site()}${path}`);
  await expect(page).toHaveURL(new RegExp(`${path}\\?flow=flw_`));
  await expect(page.locator('.ae-card')).toBeVisible();
  // Only a field for a password shows that a script has taken over.
  if (passwordField) await ready(page);
}

test('a person signs in with a password, and nothing of it is kept', async ({ page, context }) => {
  const address = await user();
  const received = record(page);
  await begin(page);
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await inPlace(page);
  await expect(page.locator('.ae-sign-in[lang="en"]')).toBeVisible();
  await expect(page.locator('.ae-card .ae-providers button')).toBeVisible();

  // The page that holds a flow is not stored.
  const answer = await page.request.get(page.url());
  expect(answer.status()).toBe(200);
  expect(answer.headers()['cache-control']).toContain('no-store');
  // What was prerendered for it holds what waits, and nothing of any request.
  const build = fileURLToPath(
    new URL('../../../apps/example/.next-cache-components/', import.meta.url),
  );
  const shell = await readFile(join(build, 'server/app/login.html'), 'utf8');
  expect(shell).toContain('ae-waiting');
  for (const word of ['ae-card', 'csrf', 'flw_']) expect(shell).not.toContain(word);

  await submit(page, address);
  await expect(account(page)).toBeVisible();
  const session = (await context.cookies()).find(({ name }) => name === sessionCookie)!.value;
  await expectNoToken(page, await received());

  // Nor is anything of a request, or a key, in a file of the build.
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

// The redirect is made inside the `<Suspense>` of the page, once the answer has begun.
test('a tab of a browser that has signed in in another goes on', async ({ page, context }) => {
  const address = await user();
  const other = await context.newPage();
  await begin(other);
  await begin(page);
  await submit(page, address);
  await expect(account(page)).toBeVisible();

  await other.reload();

  await expect(account(other)).toBeVisible();
});

test('the page of the application that needs somebody signed in sends nobody else on', async ({
  page,
}) => {
  await page.goto(`${site()}/account`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await expect(submitButton(page)).toBeVisible();
});

test('a wrong password is said at a form that keeps the address', async ({ page }) => {
  const address = await user();
  await begin(page);
  await submit(page, address, 'not the password');

  await expect(page.locator('.ae-alert')).toHaveText('The email or password is not right');
  await expect(email(page)).toHaveValue(address);
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await inPlace(page);
});

test('a person signs in with a code sent by email', async ({ page }) => {
  const address = await user();
  await begin(page);
  await link(page, 'Get a code by email instead').click();
  await expect(button(page, 'Send code')).toBeVisible();
  await email(page).fill(address);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await page.getByLabel('Code').fill((await message(address)).code!);
  await button(page, 'Confirm').click();

  await expect(account(page)).toBeVisible();
});

test('the link of an email signs in once its button is pressed', async ({ page }) => {
  const address = await user();
  await begin(page);
  await link(page, 'Get a code by email instead').click();
  await email(page).fill(address);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await page.goto((await message(address)).link!);
  await expect(button(page, 'Sign in')).toBeVisible();
  await inPlace(page);
  await button(page, 'Sign in').click();

  await expect(account(page)).toBeVisible();
});

test('a second step is set up, inside the card', async ({ page }) => {
  const address = await user({ password }, 'E2E_CACHE_SECOND_SECRET_KEY');
  await page.goto(`${env('E2E_CACHE_SECOND_URL')}/login`);
  await expect(submitButton(page)).toBeVisible();
  await ready(page);
  await submit(page, address);
  await expect(page.locator('.ae-card .ae-qr')).toBeVisible();
  const secret = (await page.locator('.ae-card .ae-secret').textContent())!.replace(/\s/g, '');
  await page.getByLabel('6-digit code').fill(totp(secret));
  await button(page, 'Confirm').click();

  await expect(page.locator('.ae-card .ae-codes')).toBeVisible();
});

test('a Recovery Code leads to the choice and one new code, inside the card', async ({ page }) => {
  const address = await user({ password }, 'E2E_CACHE_SECOND_SECRET_KEY');
  await page.goto(`${env('E2E_CACHE_SECOND_URL')}/login`);
  await expect(submitButton(page)).toBeVisible();
  await ready(page);
  await submit(page, address);
  const secret = (await page.locator('.ae-card .ae-secret').textContent())!.replace(/\s/g, '');
  await page.getByLabel('6-digit code').fill(totp(secret));
  await button(page, 'Confirm').click();
  const code = (await page.locator('.ae-card .ae-codes li').first().textContent())!;
  await page.getByLabel('I have saved these codes').check();
  await button(page, 'Continue').click();
  await expect(account(page)).toBeVisible();

  await page.context().clearCookies();
  await page.goto(`${env('E2E_CACHE_SECOND_URL')}/login`);
  await expect(submitButton(page)).toBeVisible();
  await ready(page);
  await submit(page, address);
  await link(page, 'Lost your authenticator app? Use a recovery code').click();
  await page.getByLabel('Recovery code').fill(code);
  await button(page, 'Confirm').click();

  await expect(heading(page)).toHaveText('Your recovery code was accepted');
  await inPlace(page);
  expect((await page.reload())!.headers()['cache-control']).toContain('no-store');
  await page.getByRole('button', { name: /^Keep the app I have/ }).click();
  await expect(heading(page)).toHaveText('Keep your new recovery code');
  await expect(page.locator('.ae-card .ae-codes li')).toHaveCount(1);
  await inPlace(page);
  expect((await page.reload())!.headers()['cache-control']).toContain('no-store');
});

test('a person signs up, and confirms the address', async ({ page }) => {
  const address = newEmail();
  await begin(page, '/signup');
  await inPlace(page);
  await email(page).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Create account').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await page.getByLabel('Code').fill((await message(address)).code!);
  await button(page, 'Confirm and go on').click();

  await expect(account(page)).toBeVisible();
});

// A page that is larger than React sends in one part.
test('a sign-up page with many fields of Traits takes them all', async ({ page }) => {
  const address = newEmail();
  await begin(page, '/signup');

  await inPlace(page);
  await expect(page.locator('.ae-card .ae-trait')).toHaveCount(40);
  await page.getByLabel('Extra 40').fill('the last');
  await email(page).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Create account').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
});

test('a forgotten password is replaced', async ({ page }) => {
  const address = await user();
  await begin(page, '/forgot-password', false);
  await inPlace(page);
  await email(page).fill(address);
  await button(page, 'Send link').click();
  await expect(heading(page)).toHaveText('Check your email');
  await page.goto((await message(address)).link!);
  await expect(page).toHaveURL(/\/forgot-password\?flow=flw_/);
  await ready(page);
  await page.getByLabel('New password', { exact: true }).fill(chosen);
  await button(page, 'Save password').click();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await ready(page);
  await submit(page, address, chosen);
  await expect(account(page)).toBeVisible();
});

test('an invited person chooses a first password', async ({ page }) => {
  const address = await user({ invite: true });
  await page.goto((await message(address)).link!);
  await expect(page).toHaveURL(/\/invitation\?flow=flw_/);
  await ready(page);
  await inPlace(page);
  await page.getByLabel('Password', { exact: true }).fill(chosen);
  await button(page, 'Set password').click();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
});

test('consent is asked, and signing out from the other application', async ({ page }) => {
  const address = await user();
  const enter = `${application()}/enter?client=Cached&scope=openid+email`;
  await page.goto(enter);
  await expect(submitButton(page)).toBeVisible();
  await ready(page);
  await submit(page, address);
  await expect(heading(page)).toHaveText('Cached wants to use your account');
  await inPlace(page);
  await hydrated(page);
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
  await hydrated(page);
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

test('the card alone is shown in a page of the application', async ({ page }) => {
  await begin(page);
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${site()}/card?flow=${flow}`);

  await expect(submitButton(page)).toBeVisible();
});

for (const [path, around] of [
  ['/held', 'a Suspense'],
  ['/held/later', 'a loading.tsx'],
] as const) {
  test(`${around} of the application around it hides nothing`, async ({ page }) => {
    await page.goto(`${site()}${path}`);

    await expect(page).toHaveURL(/\/login\?flow=flw_/);
    const flow = new URL(page.url()).searchParams.get('flow')!;
    await page.goto(`${site()}${path}?flow=${flow}`);
    await expect(submitButton(page)).toBeVisible();
  });
}

test('a link made with next/link begins no flow until it is followed', async ({ page }) => {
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
  await ready(page);
  expect(began).toHaveLength(1);
});

/** Loads the page of a flow again, with what `change` does to the answer. */
async function reload(
  page: Page,
  change: (answer: { body: string; headers: Record<string, string> }) => void,
) {
  await begin(page);
  await page.route('**/login?*', async (route) => {
    const response = await route.fetch();
    const answer = { body: await response.text(), headers: response.headers() };
    change(answer);
    await route.fulfill({ response, ...answer });
  });
  return (await page.reload())!;
}

test('a strict style-src leaves the page as it is', async ({ page }) => {
  const refused: string[] = [];
  page.on('console', (entry) => {
    if (/Content Security Policy.*style/.test(entry.text())) refused.push(entry.text());
  });
  const answer = await reload(page, ({ headers }) => {
    headers['content-security-policy'] =
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'; img-src 'self'";
  });
  expect(answer.headers()['content-security-policy']).toContain("style-src 'self'");
  await ready(page);

  await expect(submitButton(page)).toBeVisible();
  await inPlace(page);
  expect(refused).toEqual([]);
});

test('a person changes a detail, on a page that is sent in one piece', async ({ page }) => {
  const address = await user();
  await begin(page);
  await submit(page, address);
  await expect(account(page)).toBeVisible();

  await link(page, 'Account settings').click();
  await expect(page).toHaveURL(/\/settings\?flow=flw_/);
  // The menu, and then one of its sections.
  await expect(heading(page)).toHaveText('Your account');
  await inPlace(page);
  await page.locator('.ae-menu a').filter({ hasText: 'Personal details' }).click();
  await expect(heading(page)).toHaveText('Personal details');
  await expect(page.locator('form[novalidate]')).toBeVisible();
  await inPlace(page);
  await expect(page.locator('.ae-account')).toContainText(address);
  await page.getByLabel('Extra 40', { exact: true }).fill('Kept');
  await button(page, 'Save changes').click();

  await expect(page.locator('#flow-notice')).toHaveText('Your changes are saved');
  await expect(page.getByLabel('Extra 40', { exact: true })).toHaveValue('Kept');
});

test('the page for errors knows somebody who is signed in', async ({ page }) => {
  const address = await user();
  await begin(page);
  await submit(page, address);
  await expect(account(page)).toBeVisible();

  await page.goto(`${site()}/error?error=flow_not_found`);
  await expect(page.locator('#flow-message')).toHaveText(
    'This page has expired. Open it again from where you came',
  );
  await expect(link(page, 'Go to Tea House')).toBeVisible();
  await inPlace(page);
});
