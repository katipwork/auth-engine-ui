// Turnstile on the forms that a Tenant guards, through Browser Flows and against a released
// auth-engine. Cloudflare's script and its check are stand-ins: nothing goes out to the internet.
import { randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { turnstileNumber, turnstileSiteKey } from '../../stack/flow-turnstile.js';
import { alert, env, message, notAvailable, targetSize } from '../support.js';
import { fakeTurnstile, renders, requestsToCloudflare, solve } from './turnstile-fake.js';
import { expectLogged, hasScript, password } from './support.js';

const origin = (tenant = 'ALL') => env(`E2E_TURNSTILE_${tenant}_URL`);
const needsScript = 'This needs JavaScript. Turn it on and load the page again';
const waiting = 'Checking that you are not a robot. It is sent as soon as that is done';
const broken = 'The check that you are not a robot did not load';
const failed = 'The check that you are not a robot did not pass. Try again';
const unavailable = 'We could not check that you are not a robot. Wait a moment and try again';
const required = 'Wait for the check that you are not a robot, then try again';

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const emailField = (page: Page) => page.getByLabel('Email');
// Playwright's search by text does not look into `<noscript>`.
const needsScriptOf = (page: Page) => page.locator('.ae-needs-script');
const widget = (page: Page) => page.locator('input[name="cf-turnstile-response"]');
const said = (page: Page, text: string) => alert(page).filter({ hasText: text });
const fresh = () => `turnstile-${randomBytes(6).toString('hex')}@example.com`;

/** A User of a test's own: an address is sent one code a minute, and one link in five. */
async function user(tenant = 'ALL') {
  const email = fresh();
  const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env(`E2E_TURNSTILE_${tenant}_SECRET_KEY`),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  expect(response.status).toBe(201);
  return email;
}

/** The forms that were posted to auth-engine. */
function posted(page: Page) {
  const bodies: URLSearchParams[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/browser/flows/') && request.method() === 'POST') {
      bodies.push(new URLSearchParams(request.postData() ?? ''));
    }
  });
  return bodies;
}

async function begin(page: Page, path = '/flows/login', tenant = 'ALL') {
  await page.goto(`${origin(tenant)}${path}`);
  await expect(page).toHaveURL(/\?flow=flw_/);
}

/** The way to a code at signing in, which is guarded. */
async function byCode(page: Page, tenant = 'ALL') {
  await begin(page, '/flows/login', tenant);
  await link(page, 'Get a code by email instead').click();
  await expect(heading(page, 'Get a code by email')).toBeVisible();
}

async function sendCode(page: Page, email: string) {
  await emailField(page).fill(email);
  await button(page, 'Send code').click();
}

const atCodeStep = (page: Page) =>
  expect(heading(page, 'Enter the 6-digit code')).toBeVisible({ timeout: 15_000 });

async function confirm(page: Page, email: string, name = 'Confirm') {
  await page.getByLabel('6-digit code').fill((await message(email)).code!);
  await button(page, name).click();
  await expect(page).toHaveURL(/\/flows\/account/);
}

test.describe('with a script', () => {
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => test.skip(!hasScript(info), 'Turnstile needs a script.'));

  test('a person signs in with a code, on a form with the widget', async ({ page }) => {
    await fakeTurnstile(page);
    const cloudflare = requestsToCloudflare(page);
    const email = await user();
    const posts = posted(page);
    await begin(page);

    // The password is not guarded at signing in, and Cloudflare is told nothing of its page.
    await expect(page.locator('.ae-show')).toBeVisible();
    await expect(widget(page)).toHaveCount(0);
    expect(cloudflare).toHaveLength(0);
    await link(page, 'Get a code by email instead').click();

    await expect(widget(page)).toHaveValue(/^pass\./);
    expect(cloudflare).toHaveLength(1);
    expect(await renders(page)).toEqual([
      { sitekey: turnstileSiteKey, theme: 'light', language: 'en', size: 'flexible' },
    ]);
    const results = await new AxeBuilder({ page })
      .options(targetSize)
      .include('.ae-root')
      .analyze();
    expect(results.violations).toEqual([]);
    await sendCode(page, email);

    await atCodeStep(page);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.getAll('cf-turnstile-response')).toHaveLength(1);
    // The code is not guarded: only another one is, which cannot be asked for yet.
    expect(cloudflare).toHaveLength(1);
    await confirm(page, email);
  });

  test('another code is asked for with the widget, which comes with the button', async ({
    page,
  }) => {
    await fakeTurnstile(page);
    await page.clock.install();
    const email = await user();
    await byCode(page);
    await sendCode(page, email);
    await atCodeStep(page);
    const cloudflare = requestsToCloudflare(page);
    const posts = posted(page);
    await expect(page.getByText(/^You can send again in /)).toBeVisible();
    await expect(widget(page)).toHaveCount(0);
    expect(cloudflare).toHaveLength(0);

    await page.clock.fastForward(61_000);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await button(page, 'Send again').click();

    // Past the check: auth-engine has not seen a minute go by, and says how long is left.
    await expect(alert(page).filter({ hasText: 'You can try again in' })).toBeVisible();
    expect(posts.map((body) => body.get('method'))).toEqual(['new_code']);
    expect(posts[0]!.get('cf-turnstile-response')).toMatch(/^pass\./);
  });

  test('a person signs up with a password, and asks for another code', async ({ page }) => {
    await fakeTurnstile(page);
    await page.clock.install();
    const email = fresh();
    await begin(page, '/flows/signup');
    await emailField(page).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await button(page, 'Create account').click();
    await atCodeStep(page);

    const posts = posted(page);
    // The countdown is there once the script is: the time is moved on after that.
    await expect(page.getByText(/^You can send again in /)).toBeVisible();
    await page.clock.fastForward(61_000);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await button(page, 'Send again').click();
    await expect(alert(page).filter({ hasText: 'You can try again in' })).toBeVisible();
    expect(posts.map((body) => body.get('method'))).toEqual(['new_code']);
    await confirm(page, email, 'Confirm and go on');
  });

  test('a person signs up without a password', async ({ page }) => {
    await fakeTurnstile(page);
    const email = fresh();
    await begin(page, '/flows/signup');
    await link(page, 'Sign up without a password').click();
    await sendCode(page, email);
    await atCodeStep(page);
    await confirm(page, email, 'Confirm and go on');
  });

  test('a person asks for a link to reset the password', async ({ page }) => {
    await fakeTurnstile(page);
    const email = await user();
    await begin(page, '/flows/forgot-password');
    await emailField(page).fill(email);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await button(page, 'Send link').click();

    await expect(heading(page, 'Check your email')).toBeVisible();
    expect((await message(email)).link).toBeDefined();
  });

  test('a press before the token is there waits for it, and then sends once', async ({ page }) => {
    await fakeTurnstile(page, { mode: 'hold' });
    const posts = posted(page);
    await byCode(page);
    const email = await user();
    await emailField(page).fill(email);
    await button(page, 'Send code').click();

    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();
    await button(page, 'Send code').click({ force: true });
    expect(posts).toHaveLength(0);
    await solve(page);

    await atCodeStep(page);
    expect(posts).toHaveLength(1);
  });

  test('a press that waits is dropped for another way', async ({ page }) => {
    await fakeTurnstile(page, { mode: 'hold' });
    const posts = posted(page);
    await byCode(page);
    await sendCode(page, fresh());
    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();

    await link(page, 'Use a password instead').click();

    await expect(heading(page, 'Sign in')).toBeVisible();
    expect(posts).toHaveLength(0);
  });

  test('a code by SMS waits for the token with the number as auth-engine takes it', async ({
    page,
  }) => {
    await fakeTurnstile(page, { mode: 'hold' });
    const posts = posted(page);
    await begin(page);
    await link(page, 'Use a phone number instead').click();
    // As it is written in Thailand, which a script turns into the form that is posted.
    await page.getByLabel('Phone number').fill(turnstileNumber.replace('+66', '0'));
    await button(page, 'Send code').click();
    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();
    expect(posts).toHaveLength(0);
    await solve(page);

    await atCodeStep(page);
    expect(posts.map((body) => body.getAll('phone'))).toEqual([[turnstileNumber]]);
    expect(posts[0]!.get('cf-turnstile-response')).toMatch(/^pass\./);
  });

  test('a press that waits is dropped once the field is changed', async ({ page }) => {
    await fakeTurnstile(page, { mode: 'hold' });
    const posts = posted(page);
    await byCode(page);
    await sendCode(page, fresh());
    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();

    await emailField(page).fill(fresh());
    await expect(page.getByRole('status').filter({ hasText: waiting })).toHaveCount(0);
    await solve(page);

    await expect(widget(page)).toHaveValue(/^pass\./);
    expect(posts).toHaveLength(0);
  });

  test('a token that ran out is not sent, and the next one is waited for', async ({ page }) => {
    await fakeTurnstile(page);
    const posts = posted(page);
    await byCode(page);
    await emailField(page).fill(await user());
    await expect(widget(page)).toHaveValue(/^pass\./);
    await page.evaluate(() => window.fakeTurnstile.expire!());

    await button(page, 'Send code').click();

    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();
    expect(posts).toHaveLength(0);
  });

  test('a page that is brought back has a new token and no press that waits', async ({ page }) => {
    await fakeTurnstile(page, { mode: 'hold' });
    const posts = posted(page);
    await byCode(page);
    await sendCode(page, fresh());
    await expect(page.getByRole('status').filter({ hasText: waiting })).toBeVisible();

    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );

    await expect(page.getByRole('status').filter({ hasText: waiting })).toHaveCount(0);
    await solve(page);
    await expect(widget(page)).toHaveValue(/^pass\./);
    expect(posts).toHaveLength(0);
  });

  test('a double press sends once', async ({ page }) => {
    await fakeTurnstile(page);
    const email = await user();
    await byCode(page);
    await emailField(page).fill(email);
    await expect(widget(page)).toHaveValue(/^pass\./);
    const posts = posted(page);

    await button(page, 'Send code').dblclick();

    await atCodeStep(page);
    expect(posts).toHaveLength(1);
  });

  test('a send is held past ten seconds, and lets go with a new token', async ({ page }) => {
    await fakeTurnstile(page);
    await page.clock.install();
    await byCode(page);
    await emailField(page).fill(await user());
    await expect(widget(page)).toHaveValue(/^pass\./);
    const first = await widget(page).inputValue();
    // An answer that does not come: the page stays, and nothing tells it.
    await page.route('**/browser/flows/**', (route) => route.fulfill({ status: 204 }));
    const posts = posted(page);
    await button(page, 'Send code').click();

    // Past the ten seconds that a form that is not guarded is held for.
    await page.clock.fastForward(25_000);
    await expect(button(page, 'Send code')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'Send code').click({ force: true });
    expect(posts).toHaveLength(1);

    await page.clock.fastForward(40_000);
    await expect(button(page, 'Send code')).not.toHaveAttribute('aria-disabled', 'true');
    await expect(widget(page)).toHaveCount(1);
    await expect(widget(page)).not.toHaveValue(first);
    await page.unroute('**/browser/flows/**');
    await button(page, 'Send code').click();
    await atCodeStep(page);
  });

  test('a token that Cloudflare does not take is told, and the next try has a new one', async ({
    page,
  }) => {
    await fakeTurnstile(page, { token: 'bad.' });
    const email = await user();
    const posts = posted(page);
    await byCode(page);
    await sendCode(page, email);

    await expect(said(page, failed)).toBeVisible();
    await expect(emailField(page)).toHaveValue(email);
    // The page is a new load, with a widget and a token of its own.
    await expect(widget(page)).toHaveValue(/^bad\./);
    const next = await widget(page).inputValue();
    expect(next).not.toBe(posts[0]!.get('cf-turnstile-response'));
  });

  test('a check that Cloudflare cannot make is told', async ({ page }) => {
    await fakeTurnstile(page);
    const email = await user('DOWN');
    await byCode(page, 'DOWN');
    await sendCode(page, email);

    await expect(said(page, unavailable)).toBeVisible();
    await expect(emailField(page)).toHaveValue(email);
    await expect(widget(page)).toHaveValue(/^pass\./);
  });

  test('a form posted without a token is told to wait for the check', async ({ page }) => {
    await fakeTurnstile(page);
    const email = await user();
    await byCode(page);
    await emailField(page).fill(email);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await widget(page).evaluate((input) => input.remove());
    await button(page, 'Send code').click();

    await expect(said(page, required)).toBeVisible();
    await expect(emailField(page)).toHaveValue(email);
  });

  test('a secret that Cloudflare does not know is for the developer', async ({ page }) => {
    await fakeTurnstile(page);
    await byCode(page, 'UNKNOWN');
    await sendCode(page, await user('UNKNOWN'));

    await expect(said(page, notAvailable)).toBeVisible();
    await expectLogged('turnstile-unknown', 'Cloudflare does not know the Turnstile secret');
  });

  test('a widget that is blocked is told, can be tried again, and stops no other way', async ({
    page,
  }) => {
    let blocked = true;
    await fakeTurnstile(page);
    await page.route('https://challenges.cloudflare.com/**', (route) =>
      blocked ? route.abort() : route.fallback(),
    );
    const posts = posted(page);
    const email = await user();
    await byCode(page);
    await expect(said(page, broken)).toBeVisible();
    await sendCode(page, email);
    expect(posts).toHaveLength(0);

    await link(page, 'Use a password instead').click();
    await expect(page.locator('.ae-show')).toBeVisible();
    await emailField(page).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button(page, 'Sign in').click();
    await expect(page).toHaveURL(/\/flows\/account/);

    await page.context().clearCookies();
    await byCode(page);
    await expect(said(page, broken)).toBeVisible();
    blocked = false;
    await button(page, 'Try again').click();
    await expect(widget(page)).toHaveValue(/^pass\./);
    await expect(said(page, broken)).toHaveCount(0);
    await sendCode(page, await user());
    await atCodeStep(page);
  });

  test('a widget that fails is told and drawn again', async ({ page }) => {
    await fakeTurnstile(page, { mode: 'error' });
    await byCode(page);
    await expect(said(page, broken)).toBeVisible();

    await page.evaluate(() => (window.fakeTurnstile.mode = 'solve'));
    await button(page, 'Try again').click();

    await expect(widget(page)).toHaveValue(/^pass\./);
    await expect(widget(page)).toHaveCount(1);
  });

  test('the widget is as light or dark as the page, and speaks its language', async ({ page }) => {
    await fakeTurnstile(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await byCode(page);
    await expect(widget(page)).toHaveValue(/^pass\./);
    await page.evaluate(() => (document.body.dataset['aeTheme'] = 'dark'));
    await expect.poll(async () => (await renders(page)).at(-1)?.theme).toBe('dark');
    await page.evaluate(() => (document.body.dataset['aeTheme'] = 'system'));
    await expect.poll(async () => (await renders(page)).at(-1)?.theme).toBe('auto');
    await expect(widget(page)).toHaveCount(1);
    // Narrower than the widget at its full size.
    expect((await renders(page)).at(-1)?.size).toBe('compact');

    await page.goto(
      `${origin()}/v1/tenants/${env('E2E_TURNSTILE_ALL_TENANT')}/browser/sign-up?language=th`,
    );
    await expect(widget(page)).toHaveValue(/^pass\./);
    expect((await renders(page)).at(-1)?.language).toBe('th');
  });

  test('the script takes the nonce of a Content-Security-Policy', async ({ page }) => {
    await fakeTurnstile(page);
    const nonce = randomBytes(16).toString('base64');
    // Scripts of the application's own host, and those with the nonce, and no other.
    await page.route(`${origin()}/flows/login?**`, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replaceAll('<script', `<script nonce="${nonce}"`);
      await route.fulfill({
        response,
        body,
        headers: {
          ...response.headers(),
          'content-security-policy': `script-src 'self' 'nonce-${nonce}'`,
        },
      });
    });
    await byCode(page);

    await expect(widget(page)).toHaveValue(/^pass\./);
  });

  test('a Tenant that guards only another code has Cloudflare once it can be asked for', async ({
    page,
  }) => {
    await fakeTurnstile(page);
    await page.clock.install();
    const cloudflare = requestsToCloudflare(page);
    const email = fresh();
    await begin(page, '/flows/signup', 'NEW_CODE');
    await emailField(page).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button(page, 'Create account').click();
    await atCodeStep(page);
    await expect(page.getByText(/^You can send again in /)).toBeVisible();
    expect(cloudflare).toHaveLength(0);

    await page.clock.fastForward(61_000);

    await expect(widget(page)).toHaveValue(/^pass\./);
    expect(cloudflare).toHaveLength(1);
  });

  test('a Tenant that guards nothing has nothing of Cloudflare', async ({ page }) => {
    const cloudflare = requestsToCloudflare(page);
    await page.goto(`${env('E2E_FLOWS_CODES_URL')}/flows/login`);
    await link(page, 'Get a code by email instead').click();
    await sendCode(page, fresh());
    await atCodeStep(page);
    await page.waitForLoadState('networkidle');
    expect(cloudflare).toHaveLength(0);
  });
});

test.describe('without a script', () => {
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => test.skip(hasScript(info), 'With a script the widget is shown.'));

  test('a guarded way says what it needs, and the others work', async ({ page }) => {
    const cloudflare = requestsToCloudflare(page);
    const email = await user();
    await byCode(page);

    await expect(needsScriptOf(page)).toHaveText(needsScript);
    await expect(button(page, 'Send code')).toHaveCount(0);
    await link(page, 'Use a password instead').click();
    await expect(needsScriptOf(page)).toHaveCount(0);
    await emailField(page).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button(page, 'Sign in').click();

    await expect(page).toHaveURL(/\/flows\/account/);
    expect(cloudflare).toHaveLength(0);
  });

  test('where only another code is guarded, the code in hand works', async ({ page }) => {
    const email = fresh();
    await begin(page, '/flows/signup', 'NEW_CODE');
    await emailField(page).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button(page, 'Create account').click();
    await atCodeStep(page);

    await expect(needsScriptOf(page)).toHaveText('Sending another code needs JavaScript');
    await expect(button(page, 'Send again')).toHaveCount(0);
    await confirm(page, email, 'Confirm and go on');
  });

  for (const [what, path, name] of [
    ['signing up', '/flows/signup', 'Create account'],
    ['a reset', '/flows/forgot-password', 'Send link'],
  ] as const) {
    test(`${what}, where every way is guarded, says that it needs a script`, async ({ page }) => {
      await begin(page, path);

      await expect(needsScriptOf(page)).toHaveText(needsScript);
      await expect(button(page, name)).toHaveCount(0);
    });
  }
});

test('a reset that is guarded has no form without a site key, and the developer is told', async ({
  page,
}) => {
  await begin(page, '/flows/forgot-password', 'NO_KEY');

  await expect(alert(page)).toHaveText('We cannot send a link right now');
  await expect(emailField(page)).toHaveCount(0);
  await expectLogged('turnstile-no_key', 'Set `turnstileSiteKey` in `createAuthEngine`');
});
