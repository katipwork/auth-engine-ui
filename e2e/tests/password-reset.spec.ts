// A forgotten password and an invitation, against a released auth-engine.
import { randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Request } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import { alert, env, message, password, signIn, targetSize } from './support.js';

const origin = () => env('E2E_RESET_URL');
const chosen = 'a password chosen anew';
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const notice = (page: Page) => page.locator('.ae-notice');
const newPassword = (page: Page) => page.getByLabel('New password', { exact: true });

const resetDone =
  'Your password is set and every device is signed out. Sign in with the new password';

const keys = (tenant = 'RESET') => JSON.parse(env(`E2E_${tenant}_KEYS`)) as [string, string];

/** A User of a test's own, made as the backend of the Tenant would. */
async function user(body: object = { password }, tenant = 'RESET') {
  const email = `reset-${randomBytes(6).toString('hex')}@example.com`;
  const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: { 'X-Auth-Engine-Key': keys(tenant)[1], 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, ...body }),
  });
  expect(response.status).toBe(201);
  return { email, id: ((await response.json()) as { id: string }).id };
}

const sessions = async (id: string) =>
  (await sessionsOf(env('E2E_AUTH_ENGINE_URL'), keys()[1], id)).count;

/** The newest link to an address, once there are `count` messages to it. */
const linkTo = async (email: string, count = 1) =>
  new URL((await message(email, 'en', count)).link!);

async function ask(page: Page, email: string, at = origin()) {
  await page.goto(`${at}/forgot-password`);
  await page.getByLabel('Email').fill(email);
  await button(page, 'Send link').click();
}

async function save(page: Page, secret: string, label = 'New password', name = 'Save password') {
  await page.getByLabel(label, { exact: true }).fill(secret);
  await button(page, name).click();
}

const expired = async (page: Page) => {
  await expect(heading(page, 'This link no longer works')).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
};

/** Everything of the page that a script, or somebody who looks over a shoulder, could read. */
const readable = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify([
      location.href,
      history.state,
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      [...document.querySelectorAll('.ae-root *')].flatMap((element) =>
        [...element.attributes].map((attribute) => attribute.value),
      ),
      [...document.querySelectorAll('a')].map((anchor) => anchor.href),
    ]),
  );

test('a forgotten password is replaced, and every Session of the person ends', async ({
  page,
  browser,
}) => {
  const person = await user();
  const elsewhere = await (await browser.newContext()).newPage();
  await signIn(elsewhere, person.email, password, origin());
  await expect(elsewhere).toHaveURL(`${origin()}/account`);
  expect(await sessions(person.id)).toBe(1);

  await page.goto(`${origin()}/login`);
  await link(page, 'Forgot password?').click();
  await expect(heading(page, 'Forgot your password')).toBeVisible();
  await page.getByLabel('Email').fill(person.email);
  await button(page, 'Send link').click();
  await expect(heading(page, 'Check your email')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText(
    `If an account uses ${person.email}, we sent a link to set a new password. If you cannot find it, look in spam`,
  );

  const address = await linkTo(person.email);
  expect(address.pathname).toBe('/reset-password');
  const token = address.searchParams.get('token')!;

  const logged: string[] = [];
  page.on('console', (entry) => logged.push(entry.text()));
  await page.goto(`${address.href}&tag=a+b#part`);
  await expect(heading(page, 'Set a new password')).toBeVisible();
  await expect(button(page, 'Save password')).toBeEnabled();
  // Every other parameter is as it was.
  const left = `${origin()}/reset-password?from=mail%20box&tag=a+b#part`;
  await expect(page).toHaveURL(left);
  await expect.poll(() => readable(page)).not.toContain(token);
  await page.waitForLoadState('networkidle');

  await save(page, chosen);

  await expect(page).toHaveURL(`${origin()}/login`);
  await expect(notice(page)).toHaveText(resetDone);
  expect(await readable(page)).not.toContain(token);
  expect(logged.join('\n')).not.toContain(token);
  expect(await sessions(person.id)).toBe(0);
  await elsewhere.goto(`${origin()}/account`);
  await expect(elsewhere).toHaveURL(`${origin()}/login`);

  // Once.
  await page.reload();
  await expect(button(page, 'Sign in')).toBeEnabled();
  await expect(notice(page)).toBeEmpty();

  await signIn(page, person.email, password, origin());
  await expect(alert(page)).toHaveText('The email or password is not right');
  await signIn(page, person.email, chosen, origin());
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('the token goes to no other host, and once the script has run only to be spent', async ({
  page,
}) => {
  const at = env('E2E_RESET_LOGO_URL');
  const person = await user();
  await ask(page, person.email);
  const { search, searchParams } = await linkTo(person.email);
  const token = searchParams.get('token')!;

  // The request for the logo is the browser's own; only its answer is made up here.
  await page.route('http://logo.example.test/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
    }),
  );
  const requests: Request[] = [];
  page.on('request', (request) => requests.push(request));
  await page.goto(`${at}/reset-password${search}`);
  await expect(button(page, 'Save password')).toBeEnabled();
  await expect(page).not.toHaveURL(/token/);
  await page.waitForLoadState('networkidle');
  const settled = requests.length;
  await save(page, chosen);
  await expect(notice(page)).toHaveText(resetDone);

  const seen = await Promise.all(
    requests.map(async (request, index) => ({
      url: request.url(),
      elsewhere: new URL(request.url()).host !== new URL(at).host,
      // Made by a script, or after the page had done all that it does on arriving.
      later: ['fetch', 'xhr'].includes(request.resourceType()) || index >= settled,
      inAddress: request.url().includes(token),
      inHeaders: JSON.stringify(await request.allHeaders()).includes(token),
      inBody: (request.postData() ?? '').includes(token),
    })),
  );
  const elsewhere = seen.filter((request) => request.elsewhere);
  expect(elsewhere.map(({ url }) => url)).toContain('http://logo.example.test/logo.svg');
  expect(elsewhere.filter((r) => r.inAddress || r.inHeaders || r.inBody)).toEqual([]);
  const later = seen.filter((request) => request.later);
  expect(later.filter((r) => r.inAddress || r.inHeaders)).toEqual([]);
  expect(later.filter((r) => r.inBody).map(({ url }) => url)).toEqual([
    `${at}/auth-engine/v1/password-resets`,
  ]);
});

test('the entry of the history with the token is replaced', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  await page.goto(`${origin()}/reset-password?token=not-a-token`);
  await expect(page).toHaveURL(`${origin()}/reset-password`);

  await page.goBack();
  await expect(page).toHaveURL(`${origin()}/login`);
  await page.goForward();
  await expect(page).toHaveURL(`${origin()}/reset-password`);
});

test('no link of anybody’s makes the notice appear', async ({ page }) => {
  await page.goto(`${origin()}/login?auth-engine%3Apassword-set=reset&passwordSet=1`);
  await expect(button(page, 'Sign in')).toBeEnabled();
  await expect(notice(page)).toBeEmpty();
});

test('an invited person chooses a first password, in words of its own', async ({ page }) => {
  const person = await user({ invite: true });
  const address = await linkTo(person.email);
  expect(address.pathname).toBe('/welcome');

  await page.goto(address.href);
  await expect(heading(page, 'Welcome')).toBeVisible();
  await expect(page.locator('.ae-lead')).toHaveText(
    'An account is ready for you. Set a password to start',
  );
  await expect(page.locator('.ae-root')).not.toContainText(/new|again|forgot/i);
  await expect(page).toHaveURL(`${origin()}/welcome`);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  await expect.poll(() => readable(page)).not.toContain(address.searchParams.get('token'));

  await save(page, chosen, 'Password', 'Set password');

  await expect(page).toHaveURL(`${origin()}/login`);
  await expect(notice(page)).toHaveText('Your password is set. Sign in with it');
  await expect(page.locator('.ae-root')).not.toContainText(/new password|every device/i);
  await signIn(page, person.email, chosen, origin());
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('a link opened a second time says so, and offers a new one', async ({ page }) => {
  const person = await user();
  await ask(page, person.email);
  const address = await linkTo(person.email);
  await page.goto(address.href);
  await save(page, chosen);
  await expect(page).toHaveURL(`${origin()}/login`);

  await page.goto(address.href);
  await save(page, 'another password');

  await expired(page);
  await expect(heading(page, 'This link no longer works')).toBeFocused();
  await link(page, 'Ask for a new link').click();
  await expect(page).toHaveURL(`${origin()}/forgot-password`);
});

test('the notice is left behind with the screen it arrived on', async ({ page }) => {
  await page.goto(`${env('E2E_CODE_URL')}/login`);
  // Once the page's script has looked for the mark, so that it does not take the one set here.
  await expect(button(page, 'Sign in')).toBeEnabled();
  await page.evaluate(() => sessionStorage.setItem('auth-engine:password-set', 'reset'));
  await page.reload();
  await expect(notice(page)).toHaveText(resetDone);

  await button(page, 'Get a code by email instead').click();

  await expect(heading(page, 'Get a code by email')).toBeVisible();
  await expect(page.getByText(resetDone)).toHaveCount(0);
});

test('an invited person whose link was used is led to ask for a new one', async ({ page }) => {
  const person = await user({ invite: true });
  const invitation = await linkTo(person.email);
  await page.goto(invitation.href);
  await save(page, chosen, 'Password', 'Set password');
  await expect(page).toHaveURL(`${origin()}/login`);

  await page.goto(invitation.href);
  await save(page, chosen, 'Password', 'Set password');

  await expired(page);
  await link(page, 'Ask for a new link').click();
  await expect(page).toHaveURL(`${origin()}/forgot-password`);
  await expect(button(page, 'Send link')).toBeEnabled();
});

test('a password that is refused leaves the token for another', async ({ page }) => {
  const at = env('E2E_RESET_OPEN_URL');
  const person = await user({ password }, 'RESET_OPEN');
  await ask(page, person.email, at);
  const address = await linkTo(person.email);
  await page.goto(address.href);
  await expect(page.getByText('At least 8 characters')).toBeVisible();

  await save(page, 'short');
  await expect(page.getByText('Use at least 8 characters')).toBeVisible();
  await expect(newPassword(page)).toBeFocused();

  // Raised after the page was drawn, so that it is auth-engine that refuses.
  const configure = (length: number) =>
    fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/tenant/configuration`, {
      method: 'PATCH',
      headers: { 'X-Auth-Engine-Key': keys('RESET_OPEN')[1], 'Content-Type': 'application/json' },
      body: JSON.stringify({ min_password_length: length }),
    });
  expect((await configure(16)).status).toBe(200);
  try {
    const answered = page.waitForResponse('**/v1/password-resets');
    await save(page, 'twelve chars');
    expect((await answered).status()).toBe(400);
    // The page learns the minimum that it did not know.
    await expect(page.getByText('Use at least 16 characters')).toBeVisible();
    await expect(newPassword(page)).toBeFocused();

    await save(page, 'sixteen characters or more');
    await expect(page).toHaveURL(`${at}/login`);
  } finally {
    await configure(8);
  }
});

test('an unknown address is answered as a known one', async ({ page }) => {
  await ask(page, 'nobody@example.com');

  await expect(heading(page, 'Check your email')).toBeVisible();
  await expect(page.locator('.ae-lead')).toContainText('If an account uses nobody@example.com');
  await expect(alert(page)).toBeEmpty();
});

test('with the protection off an unknown address is said under its field', async ({ page }) => {
  await ask(page, 'nobody@example.com', env('E2E_RESET_OPEN_URL'));

  await expect(page.getByText('No account uses this email address')).toBeVisible();
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await expect(heading(page, 'Forgot your password')).toBeVisible();
});

test('the link may be asked for again after five minutes', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'waiting@example.com');
  await expect(page.locator('.ae-countdown')).toHaveText(/in (5 minutes|4 minutes 5\d seconds)$/);
  await expect(button(page, 'Send again')).toHaveCount(0);

  await page.clock.fastForward('04:00');
  await expect(page.locator('.ae-countdown')).toHaveText(/in (1 minute|5\d seconds)$/);

  await page.clock.fastForward('01:00');
  await button(page, 'Send again').click();
  await expect(page.locator('.ae-countdown')).toBeVisible();
  await expect(heading(page, 'Check your email')).toBeFocused();

  await button(page, 'Use another email').click();
  await expect(page.getByLabel('Email')).toHaveValue('waiting@example.com');
});

for (const search of ['', '?token=', '?token=a&token=b', `?token=${'a'.repeat(1000)}`]) {
  test(`the page of a reset with "${search.slice(0, 20)}" has nothing to send`, async ({
    page,
  }) => {
    await page.goto(`${origin()}/reset-password${search}`);

    await expect(heading(page, 'This link does not work')).toBeVisible();
    await expect(page.locator('input')).toHaveCount(0);
    await expect(link(page, 'Ask for a new link')).toBeVisible();
    await expect(page).toHaveURL(`${origin()}/reset-password`);
  });
}

test('the welcome page without its token asks nothing of an invited person again', async ({
  page,
}) => {
  await page.goto(`${origin()}/welcome`);

  await expect(heading(page, 'This link does not work')).toBeVisible();
  await expect(page.locator('.ae-root')).not.toContainText(/new password|again|forgot/i);
});

test('the person signed in on this browser is signed out by their reset', async ({ page }) => {
  const person = await user();
  await signIn(page, person.email, password, origin());
  await expect(page).toHaveURL(`${origin()}/account`);

  await ask(page, person.email);
  await page.goto((await linkTo(person.email)).href);
  await save(page, chosen);

  await expect(page).toHaveURL(`${origin()}/login`);
  expect(await page.context().cookies()).toEqual([]);
});

test('somebody else signed in on this browser stays so', async ({ page }) => {
  const [here, other] = [await user(), await user()];
  await signIn(page, here.email, password, origin());
  await expect(page).toHaveURL(`${origin()}/account`);

  await ask(page, other.email);
  await page.goto((await linkTo(other.email)).href);
  await save(page, chosen);
  await expect(page).toHaveURL(`${origin()}/login`);

  await page.goto(`${origin()}/account`);
  await expect(page.getByText(`Signed in as ${here.id}`)).toBeVisible();
});

test('an application that names no pages has no links to them', async ({ page }) => {
  const at = env('E2E_RESET_BARE_URL');
  await page.goto(`${at}/login`);
  await expect(button(page, 'Sign in')).toBeEnabled();
  await expect(page.locator('a')).toHaveCount(0);

  await page.goto(`${at}/forgot-password`);
  await expect(button(page, 'Send link')).toBeEnabled();
  await expect(page.locator('a')).toHaveCount(0);

  await page.goto(`${at}/reset-password?token=not-a-token`);
  await save(page, chosen);
  await expired(page);
  await expect(page.locator('.ae-lead')).toHaveText(
    'It may have run out, been used, or been replaced by a newer one',
  );
  await expect(page.locator('a')).toHaveCount(0);

  // The page says itself that the password is set.
  const person = await user();
  await ask(page, person.email);
  const address = await linkTo(person.email);
  await page.goto(`${at}/reset-password${address.search}`);
  await save(page, chosen);
  await expect(heading(page, 'Password set')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText(resetDone);
  await expect(page.locator('a')).toHaveCount(0);
});

test('a Tenant that takes no email addresses has nothing to send', async ({ page }) => {
  await page.goto(`${env('E2E_PHONE_URL')}/forgot-password`);

  await expect(heading(page, 'Forgot your password')).toBeVisible();
  await expect(page.locator('.ae-lead')).toHaveText('A password cannot be reset by email here');
  await expect(page.locator('input')).toHaveCount(0);
  await expect(link(page, 'Back to sign in')).toBeVisible();
});

for (const theme of ['light', 'dark']) {
  test(`the pages pass the accessibility check in ${theme}, and fit in 320px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 640 });
    const check = async () => {
      await page.locator('html').evaluate((html, value) => {
        html.setAttribute('data-ae-theme', value);
      }, theme);
      const { violations } = await new AxeBuilder({ page })
        .options(targetSize)
        .include('.ae-root')
        .analyze();
      expect(violations).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    };
    await page.goto(`${origin()}/login`);
    await expect(link(page, 'Forgot password?')).toBeVisible();
    await check();

    await page.goto(`${origin()}/forgot-password`);
    await button(page, 'Send link').click();
    await expect(page.getByText('Enter a full email')).toBeVisible();
    await check();

    await page.getByLabel('Email').fill('a.rather.long.address.indeed@subdomain.example.com');
    await button(page, 'Send link').click();
    await expect(heading(page, 'Check your email')).toBeVisible();
    await check();

    await page.goto(`${origin()}/welcome?token=not-a-token`);
    await expect(button(page, 'Set password')).toBeEnabled();
    await check();

    await page.goto(`${origin()}/reset-password?token=not-a-token`);
    await save(page, 'short');
    await check();
    await save(page, chosen);
    await expired(page);
    await check();

    // The sign-in page as a reset leaves the person on it.
    await page.evaluate(() => sessionStorage.setItem('auth-engine:password-set', 'reset'));
    await page.goto(`${origin()}/login`);
    await expect(notice(page)).toHaveText(resetDone);
    await check();
  });
}

test('the keyboard alone goes the whole way', async ({ page }) => {
  const person = await user();
  const tabTo = async (name: string) => {
    for (let presses = 0; presses < 10; presses += 1) {
      await page.keyboard.press('Tab');
      const focused = page.locator(':focus');
      const label = await focused.evaluate(
        (element) =>
          (element as HTMLInputElement).labels?.[0]?.textContent ?? element.textContent ?? '',
      );
      if (label === name) return;
    }
    throw new Error(`Tab never reached "${name}".`);
  };

  await page.goto(`${origin()}/login`);
  await expect(button(page, 'Sign in')).toBeEnabled();
  await tabTo('Forgot password?');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Send link')).toBeEnabled();
  await tabTo('Email');
  await page.keyboard.type(person.email);
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Check your email')).toBeFocused();

  await page.goto((await linkTo(person.email)).href);
  await expect(button(page, 'Save password')).toBeEnabled();
  await tabTo('New password');
  await page.keyboard.type(chosen);
  await page.keyboard.press('Enter');

  await expect(notice(page)).toHaveText(resetDone);
  await tabTo('Email');
  await page.keyboard.type(person.email);
  await tabTo('Password');
  await page.keyboard.type(chosen);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${origin()}/account`);
});
