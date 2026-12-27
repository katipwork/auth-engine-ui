// Signing up through a Browser Flow, against a released auth-engine: with a password, a code by
// email or SMS, or the link of the email. Every test runs with a script and without one.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { breachedPassword } from '../../stack/flow-sign-up.js';
import { newPhone, newPhoneUser, newUser, totp } from '../second-factor.js';
import {
  alert,
  env,
  expectNoToken,
  listsTraits,
  message,
  needsTraits,
  record,
  targetSize,
} from '../support.js';
import { expectLogged, hasScript, password, test } from './support.js';

const sessionCookie = '__Host-auth_engine_session';
const taken = 'This email already has an account. Sign in instead';
const notAvailable = 'Signing up is not available';
const brokenLink = 'This link no longer works. If you already confirmed, sign in';

const originOf = (tenant = 'SIGNUP') => env(`E2E_FLOW_SIGNUP_${tenant}_URL`);
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const emailField = (page: Page) => page.getByLabel('Email');
const passwordField = (page: Page) => page.getByLabel('Password', { exact: true });
const phoneField = (page: Page) => page.getByLabel('Phone number');
const codeField = (page: Page) => page.getByLabel('6-digit code');
const cookieNames = async (page: Page) => (await page.context().cookies()).map(({ name }) => name);
const otherCode = (code: string) => (code === '000000' ? '111111' : '000000');

/** A form that the script has taken over says for itself what is missing in it. */
async function ready(page: Page, info: TestInfo) {
  if (hasScript(info)) await expect(page.locator('form[novalidate]').first()).toBeVisible();
}

async function begin(page: Page, info: TestInfo, tenant = 'SIGNUP') {
  await page.goto(`${originOf(tenant)}/signup`);
  await expect(page).toHaveURL(/\/signup\?flow=flw_/);
  await ready(page, info);
}

async function choose(page: Page, info: TestInfo, name: string) {
  await link(page, name).click();
  await expect(heading(page, 'Create an account')).toBeFocused();
  await ready(page, info);
}

async function atCodeStep(page: Page, info: TestInfo) {
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
  await ready(page, info);
}

async function register(page: Page, info: TestInfo, email: string, secret = password) {
  await emailField(page).fill(email);
  await passwordField(page).fill(secret);
  await button(page, 'Create account').click();
  await atCodeStep(page, info);
}

async function sendCode(page: Page, info: TestInfo, way: 'email' | 'phone', to: string) {
  if (way === 'email') {
    await choose(page, info, 'Sign up without a password');
    await emailField(page).fill(to);
  } else {
    await choose(page, info, 'Use a phone number instead');
    await phoneField(page).fill(to);
  }
  await button(page, 'Send code').click();
}

async function confirm(page: Page, code: string) {
  await codeField(page).fill(code);
  await button(page, 'Confirm and go on').click();
}

async function signedIn(page: Page, address = `${originOf()}/account`) {
  await expect(page).toHaveURL(address);
  expect(await cookieNames(page)).toContain(sessionCookie);
}

/** A field that was refused: what was said is read with it, and it has the focus. */
async function refused(page: Page, field: ReturnType<typeof emailField>, said: string) {
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(new RegExp(said.replaceAll('.', '\\.')));
}

test('a person signs up with a password and the code that is sent', async ({ page }, info) => {
  const email = newEmail();
  const received = record(page);
  await begin(page, info);
  await expect(heading(page, 'Create an account')).toBeVisible();
  await expect(page.getByText('We will send a code to check your email')).toBeVisible();
  await expect(emailField(page)).toHaveAttribute('autocomplete', 'username');
  await expect(passwordField(page)).toHaveAttribute('autocomplete', 'new-password');
  await expect(passwordField(page)).toHaveAccessibleDescription('At least 10 characters');
  await expect(page.getByText('Already have an account? Sign in')).toBeVisible();
  await register(page, info, email);

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(
    page.getByText(`If this email has no account yet, we sent a code to ${email}`),
  ).toBeVisible();
  await expect(page.getByText('You can also open the link in the email')).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  const { code } = await message(email);
  await confirm(page, otherCode(code!));
  await expect(codeField(page)).toHaveAccessibleDescription(
    'That code does not work. Check the latest one you received, or ask for a new one',
  );
  await ready(page, info);
  await confirm(page, code!);

  await signedIn(page);
  await expectNoToken(page, await received());
});

test('a person signs up with a code by email, and no password', async ({ page }, info) => {
  const email = newEmail();
  await begin(page, info);
  await emailField(page).fill(email);

  await choose(page, info, 'Sign up without a password');
  await expect(passwordField(page)).toHaveCount(0);
  // What was typed goes along where there is a script to take it.
  await expect(emailField(page)).toHaveValue(hasScript(info) ? email : '');
  await expect(emailField(page)).toHaveAttribute('autocomplete', 'username');
  await expect(link(page, 'Set a password too')).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  await emailField(page).fill(email);
  await button(page, 'Send code').click();

  await atCodeStep(page, info);
  await confirm(page, (await message(email)).code!);
  await signedIn(page);
});

test('a person signs up with a phone number', async ({ page }, info) => {
  const phone = newPhone();
  await begin(page, info);
  await choose(page, info, 'Use a phone number instead');
  await expect(
    page.getByText('We will send a 6-digit code by SMS. No password needed'),
  ).toBeVisible();
  await expect(link(page, 'Use email instead')).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  // With a script a number can be typed as it is written in the country.
  await phoneField(page).fill(hasScript(info) ? phone.replace('+66', '0') : phone);
  await button(page, 'Send code').click();

  await atCodeStep(page, info);
  await expect(
    page.getByText(`If this number has no account yet, we sent a code to ${phone}`),
  ).toBeVisible();
  await expect(button(page, 'Use another number')).toBeVisible();
  await confirm(page, (await message(phone)).code!);
  await signedIn(page);
});

test('the link of the email signs up, and once used offers both ways on', async ({
  page,
  browser,
  javaScriptEnabled,
}, info) => {
  const email = newEmail();
  await begin(page, info);
  await register(page, info, email);
  const { link: address } = await message(email);

  await page.goto(address!);
  await expect(heading(page, 'Confirm your email')).toBeVisible();
  // Nothing is used until the button is pressed, and no way out stands beside it.
  await expect(link(page, 'Sign in')).toHaveCount(0);
  await button(page, 'Confirm and go on').click();
  await signedIn(page);

  const context = await browser.newContext({ javaScriptEnabled: javaScriptEnabled ?? true });
  const other = await context.newPage();
  await other.goto(address!);
  await button(other, 'Confirm and go on').click();

  await expect(alert(other)).toHaveText(brokenLink);
  await expect(link(other, 'Sign in')).toBeVisible();
  await button(other, 'Sign up again').click();
  await expect(heading(other, 'Create an account')).toBeVisible();
  await context.close();
});

for (const [why, secret, said] of [
  ['too short', 'short', 'Use at least 10 characters'],
  ['breached', breachedPassword, 'This password has appeared in a data breach. Choose another'],
] as const) {
  test(`a password that is ${why} is said at its field, and the address is kept`, async ({
    page,
  }, info) => {
    const email = newEmail();
    await begin(page, info);
    await emailField(page).fill(email);
    await passwordField(page).fill(secret);
    await button(page, 'Create account').click();

    // With a script a short one is held back and said by the page, in the same words.
    await refused(page, passwordField(page), said);
    await ready(page, info);
    await expect(emailField(page)).toHaveValue(email);
    if (why === 'breached') await expect(passwordField(page)).toHaveValue('');
  });
}

// The page without its attributes, where only the address differs.
async function shown(page: Page, address: string) {
  const text = await page.locator('.ae-card').innerText();
  return text.replaceAll(address, '…').replace(/\d+:\d\d|\d+ (seconds?|minutes?)/g, 'n');
}

for (const way of ['password', 'email code', 'SMS'] as const) {
  test(`by ${way}, an address that has an account looks like a new one`, async ({
    browser,
    javaScriptEnabled,
  }, info) => {
    const known =
      way === 'SMS'
        ? (await newPhoneUser('FLOW_SIGNUP_SIGNUP')).phone
        : (await newUser('FLOW_SIGNUP_SIGNUP')).email;
    const fresh = way === 'SMS' ? newPhone() : newEmail();

    const seen = [];
    for (const address of [known, fresh]) {
      const context = await browser.newContext({ javaScriptEnabled: javaScriptEnabled ?? true });
      const page = await context.newPage();
      await begin(page, info);
      const posted = page.waitForResponse((response) => response.request().method() === 'POST');
      if (way === 'password') {
        await emailField(page).fill(address);
        await passwordField(page).fill(password);
        await button(page, 'Create account').click();
      } else {
        await sendCode(page, info, way === 'SMS' ? 'phone' : 'email', address);
      }
      const status = (await posted).status();
      await atCodeStep(page, info);
      const before = await shown(page, address);
      await confirm(page, '000000');
      await expect(codeField(page)).toHaveAttribute('aria-invalid', 'true');
      await ready(page, info);
      seen.push({ status, before, after: await shown(page, address) });
      await context.close();
    }
    expect(seen[0]).toEqual(seen[1]);
  });
}

for (const way of ['password', 'email code', 'SMS'] as const) {
  test(`with the protection off, by ${way}, a taken address is said at its field`, async ({
    page,
  }, info) => {
    const known =
      way === 'SMS'
        ? (await newPhoneUser('FLOW_SIGNUP_UNPROTECTED')).phone
        : (await newUser('FLOW_SIGNUP_UNPROTECTED')).email;
    await begin(page, info, 'UNPROTECTED');
    if (way === 'password') {
      await emailField(page).fill(known);
      await passwordField(page).fill(password);
      await button(page, 'Create account').click();
    } else {
      await sendCode(page, info, way === 'SMS' ? 'phone' : 'email', known);
    }

    const field = way === 'SMS' ? phoneField(page) : emailField(page);
    await refused(
      page,
      field,
      way === 'SMS' ? 'This number already has an account. Sign in instead' : taken,
    );
    await expect(field).toHaveValue(known);
    await link(page, 'Sign in').click();
    await expect(page).toHaveURL(/\/login\?flow=flw_/);
  });
}

test('"use another email" after a password goes back to the password', async ({ page }, info) => {
  const email = newEmail();
  await begin(page, info);
  await register(page, info, email);
  await button(page, 'Use another email').click();

  await expect(passwordField(page)).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await expect(alert(page)).toHaveText('');
});

test('a form posted a second time says nothing at the step of the code', async ({
  page,
  context,
}, info) => {
  await begin(page, info);
  const other = await context.newPage();
  await other.goto(page.url());
  await ready(other, info);
  await register(page, info, newEmail());

  await emailField(other).fill(newEmail());
  await passwordField(other).fill(password);
  await button(other, 'Create account').click();

  await atCodeStep(other, info);
  await expect(alert(other)).toHaveText('');
});

test('where the person was going is kept from signing in to signing up', async ({ page }, info) => {
  const to = `${originOf()}/account?from=cart`;
  const tenant = env('E2E_FLOW_SIGNUP_SIGNUP_TENANT');
  await page.goto(
    `${originOf()}/v1/tenants/${tenant}/browser/sign-in?return_to=${encodeURIComponent(to)}`,
  );
  await expect(page.getByText('No account yet? Sign up')).toBeVisible();
  await link(page, 'Sign up').click();

  await expect(page).toHaveURL(/\/signup\?flow=flw_/);
  await ready(page, info);
  const email = newEmail();
  await register(page, info, email);
  await confirm(page, (await message(email)).code!);

  await signedIn(page, to);
});

test('where the person was going is kept from signing up to signing in', async ({ page }) => {
  const to = `${originOf()}/account?from=cart`;
  const { email } = await newUser('FLOW_SIGNUP_SIGNUP');
  const tenant = env('E2E_FLOW_SIGNUP_SIGNUP_TENANT');
  await page.goto(
    `${originOf()}/v1/tenants/${tenant}/browser/sign-up?return_to=${encodeURIComponent(to)}`,
  );
  await link(page, 'Sign in').click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await button(page, 'Sign in').click();

  await signedIn(page, to);
});

test('with phone numbers only, both pages link to each other', async ({ page }) => {
  await page.goto(`${originOf('PHONE')}/login`);
  await link(page, 'Sign up').click();

  await expect(page).toHaveURL(/\/signup\?flow=flw_/);
  await expect(phoneField(page)).toBeVisible();
  await expect(link(page, 'Use email instead')).toHaveCount(0);
  await link(page, 'Sign in').click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await expect(phoneField(page)).toBeVisible();
});

test('a closed sign-up says so, with the way to sign in and no form', async ({ page }) => {
  await page.goto(`${originOf('CLOSED')}/signup`);

  await expect(heading(page, 'Sign-up is closed')).toBeFocused();
  await expect(page.getByText('Shop is not taking new accounts here.')).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
  await link(page, 'Sign in').click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  // Nobody can sign up, so the flow gives no link and the page draws none.
  await expect(button(page, 'Sign in')).toBeVisible();
  await expect(link(page, 'Sign up')).toHaveCount(0);
});

test('a sign-up that is closed while its page is open is said so', async ({ page }, info) => {
  const tenant = hasScript(info) ? 'CLOSING' : 'CLOSING_NO_JS';
  await begin(page, info, tenant);
  const [, secret] = JSON.parse(env(`E2E_FLOW_SIGNUP_${tenant}_KEYS`)) as string[];
  const closed = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/tenant/configuration`, {
    method: 'PATCH',
    headers: { 'X-Auth-Engine-Key': secret!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sign_up: 'closed' }),
  });
  expect(closed.ok).toBe(true);
  await emailField(page).fill(newEmail());
  await passwordField(page).fill(password);
  await button(page, 'Create account').click();

  await expect(heading(page, 'Sign-up is closed')).toBeVisible();
  await expect(alert(page)).toHaveText('');
  await expect(link(page, 'Sign in')).toBeVisible();
});

test('a sign-up goes on to the second step, and as a sign-in is drawn as one', async ({
  page,
}, info) => {
  const email = newEmail();
  await begin(page, info, 'SECOND');
  await register(page, info, email);
  await confirm(page, (await message(email)).code!);

  await expect(heading(page, 'Add an authenticator app')).toBeVisible();
  const flow = new URL(page.url()).searchParams.get('flow');
  await button(page, 'Back to sign in').click();
  // The account is made by now, so the flow is one that signs in.
  await expect(heading(page, 'Sign in')).toBeVisible();
  await page.goto(`${originOf('SECOND')}/signup?flow=${flow}`);
  await expect(heading(page, 'Sign in')).toBeVisible();
  await expect(passwordField(page)).toHaveAttribute('autocomplete', 'current-password');
});

test('a sign-up with a second step signs in once that is done', async ({ page }, info) => {
  const email = newEmail();
  await begin(page, info, 'SECOND');
  await register(page, info, email);
  await confirm(page, (await message(email)).code!);
  await expect(heading(page, 'Add an authenticator app')).toBeVisible();
  await ready(page, info);
  await codeField(page).fill(totp((await page.locator('.ae-secret').textContent())!));
  await button(page, 'Confirm').click();
  await page.getByLabel('I have saved these codes').check();
  await button(page, 'Continue').click();

  await signedIn(page, `${originOf('SECOND')}/account`);
});

for (const [tenant, log, trait] of [
  ['TRAIT', 'sign-up-trait', 'the Trait "full_name"'],
  ['TRAIT_UNMANAGED', 'sign-up-trait-unmanaged', 'a Trait'],
] as const) {
  test(`with 0.5, where ${trait} is required, the developer is told, once`, async ({
    page,
  }, info) => {
    test.skip(listsTraits(), 'auth-engine 0.5 only');
    await begin(page, info, tenant);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const email = newEmail();
      await emailField(page).fill(email);
      await passwordField(page).fill(password);
      await button(page, 'Create account').click();
      await expect(alert(page)).toHaveText(notAvailable);
      await expect(emailField(page)).toHaveValue(email);
      await ready(page, info);
    }

    const said = `requires ${trait}, and these pages collect none. Make it optional`;
    await expectLogged(log, said);
    const written = await readFile(join(env('E2E_FLOWS_LOGS'), log), 'utf8');
    expect(written.split(said)).toHaveLength(2);
  });
}

test('where a Trait that nobody can give is required, no form is drawn', async ({ page }) => {
  test.skip(!listsTraits(), needsTraits);
  await page.goto(`${originOf('TRAIT_UNMANAGED')}/signup`);

  await expect(alert(page)).toHaveText(notAvailable);
  await expect(page.locator('form')).toHaveCount(0);
  await expect(link(page, 'Sign in')).toBeVisible();
  // auth-engine names no Trait that the User does not manage.
  await expectLogged('sign-up-trait-unmanaged', 'The log of auth-engine has the cause');
});

test('a sign-up whose every way is guarded draws no form', async ({ page }) => {
  await page.goto(`${originOf('GUARDED')}/signup`);

  await expect(alert(page)).toHaveText(notAvailable);
  await expect(page.locator('form')).toHaveCount(0);
  await expect(link(page, 'Sign in')).toBeVisible();
  await expectLogged('sign-up-guarded', 'The way "password" of a flow is guarded with Turnstile');
});

test('a Tenant with no sign-up page is told to the developer', async ({ page }) => {
  const response = await page.goto(`${env('E2E_FLOWS_URL')}/signup`);

  expect(response!.status()).toBe(404);
  expect(await response!.json()).toMatchObject({ error: { code: 'not_found' } });
  await expectLogged('main', 'that its `browser_sign_up_url` is set');
});

test('where signing up does not work, the page speaks of signing up', async ({ page }) => {
  await page.goto(`${env('E2E_FLOWS_NO_COOKIE_URL')}/signup`);
  await expect(alert(page)).toHaveText(notAvailable);
  await expect(heading(page, 'Create an account')).toBeVisible();

  await page.goto(`${env('E2E_FLOWS_UNREACHABLE_URL')}/signup`);
  await expect(alert(page)).toHaveText(
    'We cannot reach the sign-in service. Try again in a moment',
  );
});

test('a sign-up that is over says so and begins another', async ({ page }, info) => {
  await begin(page, info);
  await page.context().clearCookies();
  await page.reload();

  await expect(alert(page)).toHaveText('This page has expired. Start again');
  await link(page, 'Start again').click();
  await expect(page).toHaveURL(/\/signup\?flow=flw_/);
  await expect(button(page, 'Create account')).toBeVisible();
});

test('the language of the link that began the flow is that of the page', async ({ page }) => {
  const tenant = env('E2E_FLOW_SIGNUP_SIGNUP_TENANT');
  await page.goto(`${originOf()}/v1/tenants/${tenant}/browser/sign-up?language=th`);

  await expect(page.locator('.ae-root')).toHaveAttribute('lang', 'th');
  await expect(heading(page, 'สร้างบัญชี')).toBeVisible();
  await expect(button(page, 'สร้างบัญชี')).toBeVisible();
});

// From another application: its page of sign-in, and on to sign up.
async function signUpFor(page: Page, info: TestInfo, tenant: string, application: string) {
  const query = new URLSearchParams({ client: application, scope: 'openid email' });
  await page.goto(`${env('E2E_SIGN_OUT_OTHER_URL')}/enter?${query}`);
  await expect(page.locator('.ae-lead')).toHaveText(`to continue to ${application}`);
  await link(page, 'Sign up').click();
  await expect(page).toHaveURL(`${originOf(tenant)}/signup?${new URL(page.url()).searchParams}`);
  await ready(page, info);
}

const cancel = (page: Page) => button(page, 'Cancel');
const cancelled = (page: Page) =>
  expect(page.getByRole('heading', { name: 'Not entered: access_denied' })).toBeVisible();

test('a person signs up on the way to an application, and is brought back to it', async ({
  page,
}, info) => {
  const email = newEmail();
  await signUpFor(page, info, 'APP', 'Cafe');
  await expect(page.locator('.ae-lead')).toHaveText(
    'to continue to CafeWe will send a code to check your email',
  );
  await register(page, info, email);
  await confirm(page, (await message(email)).code!);

  await expect(page).toHaveURL(/\/consent\?consent_challenge=occ_/);
  await button(page, 'Allow').click();
  await expect(heading(page, 'Inside')).toBeVisible();
});

test('a sign-up for an application can be cancelled at each step, which is told so', async ({
  page,
}, info) => {
  await signUpFor(page, info, 'APP', 'Cafe');
  await expect(cancel(page)).toHaveCount(1);
  await choose(page, info, 'Sign up without a password');
  await expect(page.locator('.ae-lead')).toContainText('to continue to Cafe');
  await expect(cancel(page)).toHaveCount(1);
  await cancel(page).click();
  await cancelled(page);

  const email = newEmail();
  await signUpFor(page, info, 'APP', 'Cafe');
  await register(page, info, email);
  await expect(cancel(page)).toHaveCount(1);
  await page.goto((await message(email)).link!);
  await expect(heading(page, 'Confirm your email')).toBeVisible();
  await expect(cancel(page)).toHaveCount(1);
  await cancel(page).click();
  await cancelled(page);
});

test('a sign-up for an application that is closed meanwhile can be cancelled', async ({
  page,
}, info) => {
  const tenant = hasScript(info) ? 'APP_CLOSING' : 'APP_CLOSING_NO_JS';
  const application = hasScript(info) ? 'Bakery' : 'Bakery without a script';
  await signUpFor(page, info, tenant, application);
  const [engine, secret] = JSON.parse(env(`E2E_FLOW_SIGNUP_${tenant}_KEYS`)) as string[];
  const closed = await fetch(`${engine}/v1/admin/tenant/configuration`, {
    method: 'PATCH',
    headers: { 'X-Auth-Engine-Key': secret!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sign_up: 'closed' }),
  });
  expect(closed.ok).toBe(true);
  await emailField(page).fill(newEmail());
  await passwordField(page).fill(password);
  await button(page, 'Create account').click();

  await expect(heading(page, 'Sign-up is closed')).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  await expect(cancel(page)).toHaveCount(1);
  await cancel(page).click();
  await cancelled(page);
});

test('the keyboard alone signs up', async ({ page }, info) => {
  const email = newEmail();
  await begin(page, info);

  await page.keyboard.press('Tab');
  await expect(emailField(page)).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Tab');
  await expect(passwordField(page)).toBeFocused();
  await page.keyboard.type(password);
  if (hasScript(info)) {
    await page.keyboard.press('Tab');
    await expect(button(page, 'Show password')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(passwordField(page)).toHaveAttribute('type', 'text');
  }
  await page.keyboard.press('Tab');
  await expect(button(page, 'Create account')).toBeFocused();
  await page.keyboard.press('Space');

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await ready(page, info);
  await page.keyboard.press('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type((await message(email)).code!);
  await page.keyboard.press('Enter');
  await signedIn(page);
});

test.describe('with a script', () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false);

  test('what is missing is said by the page, and nothing is posted', async ({ page }, info) => {
    await begin(page, info);
    const url = page.url();
    await button(page, 'Create account').click();

    await refused(page, emailField(page), 'Enter a full email');
    await expect(passwordField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page).toHaveURL(url);
  });

  // axe is a script, and the page without one has the same elements.
  for (const theme of ['light', 'dark']) {
    test(`the cards pass the accessibility check in ${theme}`, async ({ page }, info) => {
      const violations = async () =>
        (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze())
          .violations;
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme as 'light' | 'dark' });
      await page.setViewportSize({ width: 320, height: 640 });
      const check = async () => {
        await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
        expect(await violations()).toEqual([]);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        ).toBeLessThanOrEqual(0);
      };
      await begin(page, info);
      await check();
      await choose(page, info, 'Use a phone number instead');
      await check();
      await choose(page, info, 'Use email instead');
      await register(page, info, newEmail());
      await check();
      await page.goto(`${originOf('CLOSED')}/signup`);
      await check();
    });
  }
});
