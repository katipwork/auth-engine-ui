// Signing up, against a released auth-engine.
import { randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { newPhone, newUser } from './second-factor.js';
import { alert, env, expectNoToken, message, password, record, targetSize } from './support.js';

const origin = () => env('E2E_SIGNUP_URL');
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const emailField = (page: Page) => page.getByLabel('Email');
const passwordField = (page: Page) => page.getByLabel('Password', { exact: true });
const phoneField = (page: Page) => page.getByLabel('Phone number');
const codeField = (page: Page) => page.getByLabel('6-digit code');
const create = (page: Page) => button(page, 'Create account');
const confirm = (page: Page) => button(page, 'Confirm and go on');

const codeSent = (email: string) => `If this email has no account yet, we sent a code to ${email}`;

async function fillForm(page: Page, email: string, secret = password, at = origin()) {
  await page.goto(`${at}/signup`);
  await emailField(page).fill(email);
  await passwordField(page).fill(secret);
  await create(page).click();
}

async function toCode(page: Page, at = origin()) {
  const email = newEmail();
  await fillForm(page, email, password, at);
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  return email;
}

async function enterCode(page: Page, to: string) {
  await codeField(page).fill((await message(to)).code!);
  await confirm(page).click();
}

/** What the page sends to the route, as it is sent. */
function requests(page: Page) {
  const sent: { path: string; body: Record<string, string> }[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (!pathname.startsWith('/auth-engine/v1/')) return;
    sent.push({ path: pathname.slice('/auth-engine/v1/'.length), body: request.postDataJSON() });
  });
  return sent;
}

const stored = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify([
      location.href,
      history.state,
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      [...document.querySelectorAll('*')].flatMap((e) => [...e.attributes].map((a) => a.value)),
    ]),
  );

const inBothThemes = async (page: Page) => {
  for (const theme of ['dark', 'light']) {
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    const { violations } = await new AxeBuilder({ page })
      .options(targetSize)
      .include('.ae-root')
      .analyze();
    expect(violations).toEqual([]);
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

const narrow = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
};

test('an email address and a password, a wrong code first', async ({ page }) => {
  const received = record(page);
  const sent = requests(page);
  const email = await toCode(page);
  await expect(page.getByText(codeSent(email))).toBeVisible();
  const { code } = await message(email);

  await codeField(page).fill(code === '000000' ? '111111' : '000000');
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(
    'That code does not work. Check the latest one you received, or ask for a new one',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await inBothThemes(page);
  const kept = await stored(page);
  for (const secret of [password, 'chl_']) expect(kept).not.toContain(secret);

  await codeField(page).fill(code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${origin()}/account`);
  expect(sent[0]).toEqual({ path: 'users', body: { email, password, language: 'en' } });
  await expectNoToken(page, await received());
});

test('an email address without a password', async ({ page }) => {
  const sent = requests(page);
  const email = newEmail();
  await page.goto(`${origin()}/signup`);
  await button(page, 'Sign up without a password').click();
  await expect(heading(page, 'Create an account')).toBeFocused();
  await expect(passwordField(page)).toHaveCount(0);

  await emailField(page).fill(email);
  await button(page, 'Send code').click();
  await enterCode(page, email);

  await expect(page).toHaveURL(`${origin()}/account`);
  expect(sent[0]).toEqual({ path: 'users', body: { email, language: 'en' } });
});

test('a phone number, which has no password', async ({ page }) => {
  const sent = requests(page);
  const phone = newPhone();
  await page.goto(`${origin()}/signup`);
  await button(page, 'Use a phone number instead').click();
  await expect(passwordField(page)).toHaveCount(0);
  await phoneField(page).fill(phone);
  await button(page, 'Send code').click();

  await expect(
    page.getByText(`If this number has no account yet, we sent a code to ${phone}`),
  ).toBeVisible();
  await enterCode(page, phone);

  await expect(page).toHaveURL(`${origin()}/account`);
  expect(sent.map(({ path }) => path)).toEqual(['users', 'phone-verifications']);
  expect(sent[0]!.body).toEqual({ phone, language: 'en' });
});

test('a Tenant that takes numbers only shows the phone screen at once', async ({ page }) => {
  await page.goto(`${env('E2E_PHONE_URL')}/signup`);

  await expect(phoneField(page)).toBeVisible();
  await expect(emailField(page)).toHaveCount(0);
  await expect(passwordField(page)).toHaveCount(0);
  await expect(button(page, 'Use email instead')).toHaveCount(0);

  const phone = newPhone();
  await phoneField(page).fill(phone);
  await button(page, 'Send code').click();
  await enterCode(page, phone);
  await expect(page).toHaveURL(`${env('E2E_PHONE_URL')}/account`);
});

test('where codes are off and numbers are not taken, neither is offered', async ({ page }) => {
  await page.goto('/signup');

  await expect(create(page)).toBeEnabled();
  await expect(button(page, 'Sign up without a password')).toHaveCount(0);
  await expect(button(page, 'Use a phone number instead')).toHaveCount(0);
});

test('the minimum length is shown, and checked before anything is sent', async ({ page }) => {
  const sent = requests(page);
  await fillForm(page, newEmail(), 'short');

  await expect(passwordField(page)).toBeFocused();
  await expect(passwordField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(passwordField(page)).toHaveAccessibleDescription(
    'At least 8 characters Use at least 8 characters',
  );
  expect(sent).toEqual([]);

  await passwordField(page).fill(password);
  await expect(passwordField(page)).not.toHaveAttribute('aria-invalid');
});

test('a breached password has words of its own, under the field', async ({ page }) => {
  // Answered here: the real check asks a service outside.
  await page.route('**/auth-engine/v1/users', (route) =>
    route.fulfill({ status: 400, json: { error: { code: 'password_breached' } } }),
  );
  await fillForm(page, newEmail());

  await expect(passwordField(page)).toBeFocused();
  await expect(passwordField(page)).toHaveAccessibleDescription(
    'At least 8 characters This password has appeared in a data breach. Choose another',
  );
  await expect(alert(page)).toBeEmpty();
});

test('an address that has an account is answered as a new one, and sent no code', async ({
  page,
}) => {
  const { email } = await newUser('SIGNUP');
  await fillForm(page, email);

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(page.getByText(codeSent(email))).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  // What it is sent is a notice.
  expect((await message(email)).code).toBeUndefined();
});

test('with the protection off, an address or a number with an account is told of', async ({
  page,
}) => {
  const at = env('E2E_UNPROTECTED_URL');
  // Without the fade from one theme to the other, which a check could catch halfway.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fillForm(page, 'ada@example.com', password, at);

  await expect(emailField(page)).toBeFocused();
  await expect(emailField(page)).toHaveAccessibleDescription(
    'This email already has an account. Sign in instead',
  );
  await expect(link(page, 'Sign in')).toHaveAttribute('href', '/login');
  await inBothThemes(page);
  await emailField(page).fill(newEmail());
  await expect(emailField(page)).not.toHaveAttribute('aria-invalid');

  await button(page, 'Use a phone number instead').click();
  await phoneField(page).fill('+66812340005');
  await button(page, 'Send code').click();
  await expect(phoneField(page)).toBeFocused();
  await expect(page.getByText('This number already has an account. Sign in instead')).toBeVisible();
});

test('another code is asked for with the challenge of the registration', async ({ page }) => {
  await page.clock.install();
  const sent = requests(page);
  const email = await toCode(page);
  const { code } = await message(email);
  await expect(page.getByText(/You can send again in/)).toBeVisible();

  await page.clock.fastForward(61_000);
  await button(page, 'Send again').click();
  await expect(page.getByText(/You can send again in/)).toBeVisible();
  // auth-engine sends none within a real minute, and says the same: the first still works.
  await codeField(page).fill(code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${origin()}/account`);
  expect(sent.map(({ path }) => path)).toEqual([
    'users',
    'email-verification-codes',
    'email-verifications',
  ]);
  expect(sent[1]!.body).toEqual({
    challenge_id: sent[2]!.body['challenge_id'],
    language: 'en',
  });
});

test('"Use another email" goes back, without the password', async ({ page }) => {
  const email = await toCode(page);

  await button(page, 'Use another email').click();

  await expect(heading(page, 'Create an account')).toBeFocused();
  await expect(emailField(page)).toHaveValue(email);
  await expect(passwordField(page)).toHaveValue('');
});

test('signing in and signing up lead to each other', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  await link(page, 'Sign up').click();
  await expect(page).toHaveURL(`${origin()}/signup`);
  await link(page, 'Sign in').click();
  await expect(page).toHaveURL(`${origin()}/login`);
});

test('no link leads to a page that is not named', async ({ page }) => {
  const at = env('E2E_NO_PAGES_URL');
  for (const path of ['/login', '/signup']) {
    await page.goto(`${at}${path}`);
    await expect(page.locator('.ae-card button[type="submit"]')).toBeEnabled();
    await expect(page.locator('.ae-card a')).toHaveCount(0);
  }
  await expect(page.getByText('Already have an account?')).toHaveCount(0);

  await page.goto(`${at}/signup?challenge_id=chl_x&code=123456`);
  await confirm(page).click();
  await expect(alert(page)).toHaveText(
    'This link no longer works. If you already confirmed, sign in',
  );
  await expect(page.locator('.ae-card a')).toHaveCount(0);
  await button(page, 'Sign up again').click();
  await expect(create(page)).toBeVisible();
});

test.describe('closed sign-up', () => {
  const closedAt = () => env('E2E_CLOSED_URL');

  test('shows the closed screen, with no form', async ({ page }) => {
    await narrow(page);
    await page.goto(`${closedAt()}/signup`);

    await expect(heading(page, 'Sign-up is closed')).toBeVisible();
    await expect(
      page.getByText('New accounts are not being taken here. If you have one, sign in as usual'),
    ).toBeVisible();
    await expect(page.locator('.ae-card :is(input, button, a)')).toHaveCount(0);
    await inBothThemes(page);
  });

  test('is shown for a link too, which leaves the address', async ({ page }) => {
    const sent = requests(page);
    await page.goto(`${closedAt()}/signup?challenge_id=chl_x&code=123456`);

    await expect(heading(page, 'Sign-up is closed')).toBeVisible();
    await expect(page).toHaveURL(`${closedAt()}/signup`);
    expect(sent).toEqual([]);
  });

  test('that happens while the page is open shows the same screen', async ({ page, context }) => {
    const at = env('E2E_CLOSING_URL');
    const other = await context.newPage();
    await page.goto(`${at}/login`);
    await expect(link(page, 'Sign up')).toBeVisible();
    await toCode(other, at);
    await page.goto(`${at}/signup`);
    await emailField(page).fill(newEmail());
    await passwordField(page).fill(password);

    const [, secretKey] = JSON.parse(env('E2E_CLOSING_KEYS')) as [string, string];
    const closed = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/tenant/configuration`, {
      method: 'PATCH',
      headers: { 'X-Auth-Engine-Key': secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sign_up: 'closed' }),
    });
    expect(closed.status).toBe(200);

    // At registering, and at returning a code.
    await create(page).click();
    await codeField(other).fill('123456');
    await confirm(other).click();
    for (const shown of [page, other]) {
      await expect(heading(shown, 'Sign-up is closed')).toBeFocused();
      await expect(shown.getByText('Tea <b>House</b> & Co is not taking new')).toBeVisible();
      await expect(link(shown, 'Sign in')).toHaveAttribute('href', '/login');
    }
    await page.goto(`${at}/login`);
    await expect(button(page, 'Sign in')).toBeEnabled();
    await expect(link(page, 'Sign up')).toHaveCount(0);
  });
});

test.describe('the link of a verification', () => {
  async function linkFor(page: Page) {
    const email = newEmail();
    const asked = await page.request.post(`${origin()}/auth-engine/v1/users`, {
      headers: { origin: origin() },
      data: { email, password },
    });
    expect(asked.status()).toBe(202);
    const address = new URL((await message(email)).link!);
    expect(address.pathname).toBe('/signup');
    return {
      email,
      address: address.href,
      values: [address.searchParams.get('challenge_id')!, address.searchParams.get('code')!],
    };
  }

  test('arrives from the server, leaves the address, and works only on a click', async ({
    page,
  }) => {
    const { address, values } = await linkFor(page);
    const sent = requests(page);
    const logged: string[] = [];
    page.on('console', (entry) => logged.push(entry.text()));
    const received = record(page);

    const html = await (await page.request.get(address)).text();
    expect(html).toContain('Confirm your email');
    expect(html).not.toContain('new-password');

    await page.goto(address);
    await expect(confirm(page)).toBeEnabled();
    await expect(page).toHaveURL(`${origin()}/signup?from=mail%20box`);
    for (const value of values) await expect.poll(() => stored(page)).not.toContain(value);
    await page.waitForLoadState('networkidle');
    expect(sent).toEqual([]);

    await confirm(page).click();

    await expect(page).toHaveURL(`${origin()}/account`);
    for (const value of values) expect(logged.join('\n')).not.toContain(value);
    await expectNoToken(page, await received());
  });

  test('opened a second time offers to sign in first, then to sign up again', async ({
    page,
    context,
  }) => {
    const { address } = await linkFor(page);
    await page.goto(address);
    await confirm(page).click();
    await expect(page).toHaveURL(`${origin()}/account`);
    await context.clearCookies();
    await narrow(page);

    await page.goto(address);
    await confirm(page).click();

    await expect(alert(page)).toHaveText(
      'This link no longer works. If you already confirmed, sign in',
    );
    await expect(heading(page, 'Confirm your email')).toBeFocused();
    await inBothThemes(page);
    await page.keyboard.press('Tab');
    await expect(link(page, 'Sign in')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Sign up again')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading(page, 'Create an account')).toBeFocused();
    await expect(alert(page)).toBeEmpty();
  });
});

test('a link that could not be tried keeps its button, and offers other ways', async ({ page }) => {
  // Answered here, so that nothing is counted against anybody.
  await page.route('**/auth-engine/v1/email-verifications', (route) =>
    route.fulfill({
      status: 429,
      headers: { 'Retry-After': '30' },
      json: { error: { code: 'rate_limited' } },
    }),
  );
  await page.goto(`${origin()}/signup?challenge_id=chl_x&code=123456`);
  await expect(link(page, 'Sign in')).toHaveCount(0);
  await confirm(page).click();

  await expect(alert(page)).toHaveText('Too many tries. You can try again in 30 seconds');
  await expect(confirm(page)).toBeVisible();
  await expect(link(page, 'Sign in')).toHaveAttribute('href', '/login');
  await button(page, 'Sign up again').click();
  await expect(heading(page, 'Create an account')).toBeFocused();
});

test.describe('a Pending Sign-in at the end of a verification', () => {
  const noSession = async (page: Page, at: string) => {
    expect((await page.context().cookies()).map(({ name }) => name)).not.toContain(
      '__Host-auth_engine_session',
    );
    await page.goto(`${at}/account`);
    await expect(page).toHaveURL(`${at}/login`);
  };

  test('of a Second Factor goes on to the Enrolment', async ({ page }) => {
    const at = env('E2E_SECOND_FACTOR_URL');
    const received = record(page);
    const email = await toCode(page, at);
    await enterCode(page, email);

    await expect(heading(page, 'Add an authenticator app')).toBeFocused();
    await expect(page.locator('.ae-qr')).toBeVisible();
    await expectNoToken(page, await received());
    // The account is made, so the way out is to sign in.
    await button(page, 'Back to sign in').click();
    await expect(page).toHaveURL(`${at}/login`);
    await noSession(page, at);
  });

  test('of a missing phone number goes on to ask for one', async ({ page }) => {
    const at = env('E2E_IDENTIFIER_URL');
    const email = await toCode(page, at);
    await enterCode(page, email);

    await expect(heading(page, 'Add a phone number')).toBeFocused();
    await noSession(page, at);
  });

  test('that has ended says so, and leads to signing in', async ({ page }) => {
    const at = env('E2E_SECOND_FACTOR_URL');
    // Answered here: a real one ends after ten minutes.
    await page.route('**/auth-engine/v1/user/second-factor', (route) =>
      route.fulfill({ status: 401, json: { error: { code: 'invalid_credentials' } } }),
    );
    const email = await toCode(page, at);
    await enterCode(page, email);

    await expect(heading(page, 'Sign in to finish')).toBeFocused();
    await expect(alert(page)).toHaveText('This sign-in has ended. Sign in again');
    await expect(link(page, 'Sign in')).toHaveAttribute('href', '/login');
    await expect(create(page)).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await inBothThemes(page);
  });
});

test('a token in the body signs nobody in, where cookie mode is off', async ({ page }) => {
  const at = env('E2E_COOKIE_OFF_URL');
  const received = record(page);
  const email = await toCode(page, at);
  await enterCode(page, email);

  await expect(alert(page)).toHaveText('Signing up is not available');
  await expect(page).toHaveURL(`${at}/signup`);
  await expectNoToken(page, await received());
});

test('the keyboard alone signs up', async ({ page }) => {
  const email = newEmail();
  await page.goto(`${origin()}/signup`);
  await expect(create(page)).toBeEnabled();

  await page.keyboard.press('Tab');
  await expect(emailField(page)).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Tab');
  await expect(passwordField(page)).toBeFocused();
  await page.keyboard.type(password);
  await page.keyboard.press('Tab');
  await expect(button(page, 'Show password')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(passwordField(page)).toHaveAttribute('type', 'text');
  await page.keyboard.press('Tab');
  await expect(create(page)).toBeFocused();
  await page.keyboard.press('Space');

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type((await message(email)).code!);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('every screen passes the accessibility check in both themes, and fits in 320px', async ({
  page,
}) => {
  await narrow(page);
  await page.goto(`${origin()}/signup`);
  await inBothThemes(page);
  await create(page).click();
  await expect(emailField(page)).toHaveAttribute('aria-invalid', 'true');
  await inBothThemes(page);
  await button(page, 'Sign up without a password').click();
  await inBothThemes(page);
  await button(page, 'Use a phone number instead').click();
  await inBothThemes(page);
  await button(page, 'Use email instead').click();
  await emailField(page).fill(`${'long'.repeat(12)}-${newEmail()}`);
  await passwordField(page).fill(password);
  await create(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await inBothThemes(page);
  await page.goto(`${origin()}/signup?challenge_id=chl_x&code=123456`);
  await inBothThemes(page);
  await page.goto(`${origin()}/login`);
  await inBothThemes(page);
});
