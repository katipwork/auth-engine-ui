// The second step of a Browser Flow, against a released auth-engine: a Second Factor, an
// Enrolment with its Recovery Codes, and an Identifier that is missing. Every test runs with a
// script and without one.
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect, type Page, type TestInfo } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  api,
  enrolledUser,
  newPhone,
  newPhoneUser,
  newUser,
  pendingToken,
  readQr,
  totp,
  wrongTotp,
} from '../second-factor.js';
import { brandName } from '../../stack/flows.js';
import type { Tenant } from '../second-factor.js';
import { alert, env, message, targetSize } from '../support.js';
import { expectLogged, hasScript, password, submit, test, userOf } from './support.js';

const sessionCookie = '__Host-auth_engine_session';
const ended = 'This sign-in has ended. Sign in again';
// The flow does not say which of the two forms a refused code was typed in.
const refused = 'That code was not accepted. Try again';

const originOf = (tenant: Tenant) => env(`E2E_${tenant}_URL`);
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const codeField = (page: Page) => page.getByLabel('6-digit code');
const cookieNames = async (page: Page) => (await page.context().cookies()).map(({ name }) => name);
const kept = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('ae-')));
/** Fails when the page scrolls sideways in a window of 320px. */
async function fits(page: Page) {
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
async function axe(page: Page, info: TestInfo) {
  await fits(page);
  if (!hasScript(info)) return;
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
async function ready(page: Page, info: TestInfo) {
  if (hasScript(info)) await expect(page.locator('form[novalidate]').first()).toBeVisible();
}

async function screen(page: Page, info: TestInfo, name: string) {
  await expect(heading(page, name)).toBeVisible();
  await ready(page, info);
}

/** From the password to whatever the account is asked for next. */
async function signInTo(page: Page, info: TestInfo, tenant: Tenant, email: string) {
  await page.goto(`${originOf(tenant)}/login`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, email);
}

async function confirm(page: Page, code: string, field = codeField(page)) {
  await field.fill(code);
  await button(page, 'Confirm').click();
}

const secretOf = (page: Page) => page.locator('.ae-secret').textContent() as Promise<string>;
const codesOf = (page: Page) => page.locator('.ae-codes li').allTextContents();

async function enrol(page: Page, info: TestInfo) {
  await screen(page, info, 'Add an authenticator app');
  const secret = await secretOf(page);
  await confirm(page, totp(secret));
  await screen(page, info, 'Keep your recovery codes');
  return secret;
}

async function goOn(page: Page) {
  await page.getByLabel('I have saved these codes').check();
  await button(page, 'Continue').click();
}

async function signedIn(page: Page, tenant: Tenant) {
  await expect(page).toHaveURL(`${originOf(tenant)}/account`);
  expect(await cookieNames(page)).toContain(sessionCookie);
}

/** The server said so of the page that is shown. */
async function expectNotStored(page: Page) {
  const response = await page.reload();
  expect(response!.headers()['cache-control']).toContain('no-store');
}

const logOf = (application: string) => readFile(join(env('E2E_FLOWS_LOGS'), application), 'utf8');

test('an Enrolment shows a QR code and its key, and confirms them', async ({ page }, info) => {
  const { email } = await newUser('FLOW_SECOND');
  const addresses: string[] = [];
  page.on('request', (request) => addresses.push(request.url() + (request.postData() ?? '')));
  await signInTo(page, info, 'FLOW_SECOND', email);

  await screen(page, info, 'Add an authenticator app');
  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  await expectNotStored(page);
  await ready(page, info);
  const secret = await secretOf(page);
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  const read = await readQr(page);
  expect(new URL(read!).searchParams.get('secret')).toBe(secret);
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  const picture = (await page.locator('svg.ae-qr').boundingBox())!;
  const across = Number((await page.locator('svg.ae-qr').getAttribute('viewBox'))!.split(' ')[2]);
  expect(picture.width / across).toBeGreaterThanOrEqual(3);
  // The address that holds the secret is in the picture alone, and written nowhere.
  expect(await page.content()).not.toContain('otpauth');
  await axe(page, info);

  if (hasScript(info)) {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await button(page, 'Copy key').click();
    await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(secret);
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException('No.'));
    });
    await button(page, 'Copy key').click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Copying did not work here' }),
    ).toBeVisible();
  } else {
    await expect(button(page, 'Copy key')).toHaveCount(0);
  }

  await confirm(page, wrongTotp(secret));
  await expect(codeField(page)).toHaveAccessibleDescription(
    'That code is not right. Wait for the next one in the app and try again',
  );
  await expect(codeField(page)).toBeFocused();
  expect(await secretOf(page)).toBe(secret);
  await ready(page, info);
  await confirm(page, totp(secret));

  await screen(page, info, 'Keep your recovery codes');
  // What the application's server wrote of all of this.
  await expectLogged('second-step', 'to begin');
  const log = await logOf('second-step');
  const codes = await codesOf(page);
  for (const text of [secret, 'otpauth', ...codes]) {
    expect(log).not.toContain(text);
    expect(
      await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage })),
    ).not.toContain(text);
    expect(page.url()).not.toContain(text);
  }
  // Going on sends neither, and nor does what follows it.
  await ready(page, info);
  await goOn(page);
  await signedIn(page, 'FLOW_SECOND');
  // Nothing but the forms was sent anywhere, and no address or log holds either.
  const after = await logOf('second-step');
  for (const text of [secret, 'otpauth', ...codes]) {
    expect(addresses.join(' ')).not.toContain(text);
    expect(after).not.toContain(text);
  }
});

test('the Session of somebody else in the browser is in nobody’s way', async ({ page }, info) => {
  // Signed in to another application of the same host: a cookie is of a host, whatever the port.
  await page.goto(`${env('E2E_FLOWS_URL')}/login`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, userOf('ada', info));
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);

  const { email, id } = await newUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', email);
  await enrol(page, info);
  await goOn(page);

  await signedIn(page, 'FLOW_SECOND');
  await expect(page.getByText(`Signed in as ${id}`)).toBeVisible();
});

test('the Recovery Codes are shown until the person goes on', async ({ page }, info) => {
  const { email } = await newUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', email);
  const before = () => new URL(page.url()).searchParams.get('flow');
  await screen(page, info, 'Add an authenticator app');
  const flow = before();
  await enrol(page, info);
  // auth-engine shows them in a flow of its own.
  expect(before()).not.toBe(flow);

  await expect(heading(page, 'Keep your recovery codes')).toBeFocused();
  const codes = await codesOf(page);
  expect(codes).toHaveLength(10);
  await expectNotStored(page);
  await ready(page, info);
  expect(await codesOf(page)).toEqual(codes);
  await axe(page, info);

  if (hasScript(info)) {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await button(page, 'Copy').click();
    await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${codes.join('\n')}\n`);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Download').click(),
    ]);
    expect(await readFile((await download.path())!, 'utf8')).toBe(`${codes.join('\n')}\n`);
  } else {
    await expect(button(page, 'Copy')).toHaveCount(0);
    await expect(button(page, 'Download')).toHaveCount(0);
  }

  // Printed from a dark theme, the codes are dark on the paper.
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const [red, green, blue] = (
    await page.locator('.ae-codes').evaluate((list) => getComputedStyle(list).color)
  )
    .match(/[\d.]+/g)!
    .map(Number);
  expect(Math.max(red!, green!, blue!)).toBeLessThan(100);
  await page.emulateMedia({ media: 'screen', colorScheme: 'light' });

  // Not without the box, which the browser holds back without a script.
  await button(page, 'Continue').click();
  if (hasScript(info)) {
    await expect(page.getByText('Save the codes, then tick the box')).toBeVisible();
  }
  await expect(heading(page, 'Keep your recovery codes')).toBeVisible();
  await goOn(page);
  await signedIn(page, 'FLOW_SECOND');

  await page.goBack();
  await expect(page.locator('.ae-codes')).toHaveCount(0);
});

test('the Back button does not bring the codes back from the cache of the browser', async ({
  javaScriptEnabled,
}, info) => {
  // Only a script can tell that a page was brought back. The README says what happens without.
  test.skip(!hasScript(info), 'A browser may bring the page back where there is no script.');
  // Playwright turns that cache off, which every browser of a person has on.
  const browser = await chromium.launch({
    channel: 'chromium',
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  });
  try {
    const context = await browser.newContext({ javaScriptEnabled: javaScriptEnabled! });
    const page = await context.newPage();
    const { email } = await newUser('FLOW_SECOND');
    await signInTo(page, info, 'FLOW_SECOND', email);
    await enrol(page, info);
    await goOn(page);
    await signedIn(page, 'FLOW_SECOND');

    // A page that the browser brings back from its cache fires no load.
    await page.goBack({ waitUntil: 'commit' });
    await expect(page).toHaveURL(/\/login/);
    await page.waitForTimeout(1000);
    await expect(page.locator('.ae-codes')).toHaveCount(0);
    await expect(page.locator('.ae-secret')).toHaveCount(0);
    // Further back is the page that had the secret.
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForTimeout(1000);
    await expect(page.locator('.ae-secret')).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

test('a Second Factor is asked for, by a code of the app or a Recovery Code', async ({
  page,
}, info) => {
  const user = await enrolledUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', user.email);
  await screen(page, info, 'Confirm it is you');
  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await expect(codeField(page)).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(codeField(page)).toHaveAttribute('inputmode', 'numeric');
  await axe(page, info);

  await confirm(page, wrongTotp(user.secret));
  await expect(alert(page)).toHaveText(refused);
  await expect(codeField(page)).toHaveAccessibleDescription(refused);
  await expect(codeField(page)).toBeFocused();
  await expect(codeField(page)).toHaveValue('');
  await axe(page, info);

  await page.getByRole('link', { name: 'Use a recovery code instead' }).click();
  await screen(page, info, 'Use a recovery code');
  await expect(heading(page, 'Use a recovery code')).toBeFocused();
  await expect(alert(page)).toHaveText('');
  const field = page.getByLabel('Recovery code');
  await expect(field).toHaveAttribute('autocomplete', 'off');
  await confirm(page, 'AAAAA-AAAAA', field);
  await screen(page, info, 'Confirm it is you');
  await expect(alert(page)).toHaveText(refused);

  await page.getByRole('link', { name: 'Use a recovery code instead' }).click();
  await screen(page, info, 'Use a recovery code');
  // As somebody types it, where there is a script to write it as auth-engine takes it.
  const code = user.recoveryCodes[0]!;
  await confirm(page, hasScript(info) ? ` ${code.toLowerCase().replace('-', ' ')}` : code, field);
  await signedIn(page, 'FLOW_SECOND');
});

test('a code of the app with a space in it is taken', async ({ page }, info) => {
  const user = await enrolledUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', user.email);
  await screen(page, info, 'Confirm it is you');
  const code = totp(user.secret, 1);
  // auth-engine takes six digits and nothing else, so without a script the browser holds it back.
  await confirm(page, hasScript(info) ? `${code.slice(0, 3)} ${code.slice(3)}` : code);
  await signedIn(page, 'FLOW_SECOND');
});

test('a sign-in that has ended goes back to the first step and says so', async ({ page }, info) => {
  const user = await enrolledUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', user.email);
  await screen(page, info, 'Confirm it is you');
  // Five wrong codes end it.
  for (let guess = 0; guess < 5; guess += 1) {
    await ready(page, info);
    await confirm(page, wrongTotp(user.secret));
    if (guess < 4) await expect(codeField(page)).toHaveValue('');
  }
  await expect(heading(page, 'Sign in')).toBeVisible();
  await expect(alert(page)).toHaveText(ended);
  await axe(page, info);
  // And the person signs in again from there.
  await submit(page, user.email);
  await screen(page, info, 'Confirm it is you');
  await button(page, 'Back to sign in').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  await expect(alert(page)).toHaveText('');
});

test('a Second Factor that is turned off meanwhile is told, and the set-up is logged', async ({
  page,
}, info) => {
  // A Tenant for each project: a test changes its policy.
  const tenant = hasScript(info) ? 'FLOW_CLOSING' : 'FLOW_CLOSING_NO_JS';
  const { email } = await newUser(tenant);
  const [, secretKey] = JSON.parse(env(`E2E_${tenant}_KEYS`)) as string[];
  const policy = async (second_factor_policy: 'off' | 'required') => {
    const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/tenant/configuration`, {
      method: 'PATCH',
      headers: { 'X-Auth-Engine-Key': secretKey!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ second_factor_policy }),
    });
    expect(response.ok).toBe(true);
  };
  await signInTo(page, info, tenant, email);
  await screen(page, info, 'Add an authenticator app');
  const secret = await secretOf(page);
  await policy('off');
  try {
    await confirm(page, totp(secret));
    await expect(alert(page)).toHaveText('Signing in is not available');
    await expect(page.locator('.ae-qr, .ae-secret, input[name=code]')).toHaveCount(0);
    await expectLogged(
      hasScript(info) ? 'second-closing' : 'second-closing-no-js',
      'A sign_in flow was answered with "second_factor_disabled".',
    );
    // The only way on, and as wide as the buttons of the other pages.
    const width = async (selector: string) => (await page.locator(selector).boundingBox())!.width;
    expect(await width('.ae-card .ae-submit')).toBe(await width('.ae-header'));
    await button(page, 'Back to sign in').click();
    await expect(heading(page, 'Sign in')).toBeVisible();
  } finally {
    await policy('required');
  }
});

test('a sign-in with an Enrolment and a missing number, from the password to the account', async ({
  page,
}, info) => {
  const { email } = await newUser('FLOW_BOTH');
  const held = (await newPhoneUser('FLOW_BOTH')).phone;
  await signInTo(page, info, 'FLOW_BOTH', email);
  await enrol(page, info);
  await goOn(page);

  await screen(page, info, 'Add a phone number');
  await expect(heading(page, 'Add a phone number')).toBeFocused();
  await axe(page, info);
  const field = page.getByLabel('Phone number');
  const send = () => button(page, 'Send code').click();
  // A number of a country that the Tenant sends no SMS to.
  await field.fill('+12133734253');
  await send();
  await expect(field).toHaveAccessibleDescription(/We cannot send a code to this number/);
  await expect(field).toBeFocused();
  await ready(page, info);

  // A number that another account holds is answered as any other.
  const number = held;
  await field.fill(hasScript(info) ? number.replace('+66', '0') : number);
  await send();
  await screen(page, info, 'Enter the 6-digit code');
  await expect(
    page.getByText(`If this number can be used, we sent a code to ${number}`),
  ).toBeVisible();
  if (hasScript(info)) await expect(page.locator('.ae-countdown')).toBeVisible();
  else {
    await button(page, 'Send again').click();
    await expect(alert(page)).toHaveText(/^Not yet/);
  }
  await ready(page, info);
  await axe(page, info);
  // It is sent no code, so whatever is typed is wrong.
  await confirm(page, '000000');
  await expect(codeField(page)).toHaveAccessibleDescription(/That code does not work/);

  await button(page, 'Use another number').click();
  await screen(page, info, 'Add a phone number');
  await expect(field).toHaveValue(number);
  const other = newPhone();
  await field.fill(other);
  await send();
  await screen(page, info, 'Enter the 6-digit code');
  await confirm(page, (await message(other)).code!);

  await signedIn(page, 'FLOW_BOTH');
  await page.goto(`${originOf('FLOW_BOTH')}/error`);
  expect(await kept(page)).toEqual([]);
});

test('an account that lacks an email address is asked for one', async ({ page }, info) => {
  const { phone } = await newPhoneUser('FLOW_NEEDS_EMAIL');
  const email = `${phone.slice(1)}@example.com`;
  await page.goto(`${originOf('FLOW_NEEDS_EMAIL')}/login?`);
  await page.getByRole('link', { name: 'Use a phone number instead' }).click();
  await screen(page, info, 'Sign in with your phone');
  await page.getByLabel('Phone number').fill(phone);
  await button(page, 'Send code').click();
  await screen(page, info, 'Enter the 6-digit code');
  await confirm(page, (await message(phone)).code!);

  await screen(page, info, 'Add an email address');
  await expect(heading(page, 'Add an email address')).toBeFocused();
  await axe(page, info);
  // What the browser takes and auth-engine does not.
  await page.getByLabel('Email').fill('a@b');
  await button(page, 'Send code').click();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription(/Enter a full email/);
  await ready(page, info);
  await page.getByLabel('Email').fill(email);
  await button(page, 'Send code').click();
  await screen(page, info, 'Enter the 6-digit code');
  await expect(
    page.getByText(`If this address can be used, we sent a code to ${email}`),
  ).toBeVisible();
  await confirm(page, (await message(email)).code!);
  await signedIn(page, 'FLOW_NEEDS_EMAIL');
});

test('leaving the code of a number by "Back to sign in" keeps nothing of it', async ({
  page,
}, info) => {
  test.skip(!hasScript(info), 'Without a script nothing is kept at all.');
  const { email } = await newUser('FLOW_BOTH');
  await signInTo(page, info, 'FLOW_BOTH', email);
  await enrol(page, info);
  await goOn(page);
  await screen(page, info, 'Add a phone number');
  const number = newPhone();
  await page.getByLabel('Phone number').fill(number.replace('+66', '0'));
  await button(page, 'Send code').click();
  await screen(page, info, 'Enter the 6-digit code');
  expect(await kept(page)).not.toEqual([]);
  await button(page, 'Back to sign in').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  expect(await kept(page)).toEqual([]);
});

test('a long name of a Tenant still makes a QR code that is read on a narrow page', async ({
  page,
}, info) => {
  const { email } = await newUser('FLOW_THAI');
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`${originOf('FLOW_THAI')}/login`);
  await page.getByLabel('อีเมล').fill(email);
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
  await expect(heading(page, 'เพิ่มแอปยืนยันตัวตน')).toBeVisible();

  await expect(page.locator('.ae-lead')).toContainText(`${brandName} ขอให้ทุกบัญชีมีขั้นที่สอง`);
  const secret = await secretOf(page);
  expect(new URL((await readQr(page))!).searchParams.get('secret')).toBe(secret);
  const picture = (await page.locator('svg.ae-qr').boundingBox())!;
  const across = Number((await page.locator('svg.ae-qr').getAttribute('viewBox'))!.split(' ')[2]);
  info.annotations.push({ type: 'module', description: `${picture.width / across}px` });
  expect(picture.width / across).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('a code by email, and the link of it, go on to the Second Factor', async ({ page }, info) => {
  const byCode = await enrolledUser('FLOW_SECOND');
  const origin = originOf('FLOW_SECOND');
  const askForCode = async (email: string) => {
    await page.goto(`${origin}/login`);
    await page.getByRole('link', { name: 'Get a code by email instead' }).click();
    await screen(page, info, 'Get a code by email');
    await page.getByLabel('Email').fill(email);
    await button(page, 'Send code').click();
    await screen(page, info, 'Enter the 6-digit code');
    // The first message to an enrolled User tells of the Second Factor; the code comes second.
    return message(email, 'en', 2);
  };

  await confirm(page, (await askForCode(byCode.email)).code!);
  await screen(page, info, 'Confirm it is you');
  await expect(codeField(page)).toHaveValue('');
  await button(page, 'Back to sign in').click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();

  const byLink = await enrolledUser('FLOW_SECOND');
  await page.goto((await askForCode(byLink.email)).link!);
  await button(page, 'Sign in').click();
  await screen(page, info, 'Confirm it is you');
  await confirm(page, totp(byLink.secret, 1));
  await signedIn(page, 'FLOW_SECOND');
});

test('leaving the second step on a Tenant of numbers only shows the phone screen', async ({
  page,
}, info) => {
  const { phone } = await newPhoneUser('FLOW_PHONE');
  await page.goto(`${originOf('FLOW_PHONE')}/login`);
  await page.getByLabel('Phone number').fill(phone);
  await button(page, 'Send code').click();
  await screen(page, info, 'Enter the 6-digit code');
  await confirm(page, (await message(phone)).code!);
  await screen(page, info, 'Add an authenticator app');

  await button(page, 'Back to sign in').click();

  await expect(heading(page, 'Sign in with your phone')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveCount(0);
});

test('a wait at the second step is told', async ({ page }, info) => {
  const user = await enrolledUser('FLOW_SECOND');
  // Five failures for an account are free, and they are made elsewhere.
  const other = await pendingToken('FLOW_SECOND', user.email);
  await signInTo(page, info, 'FLOW_SECOND', user.email);
  await screen(page, info, 'Confirm it is you');
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await api('FLOW_SECOND', '/sessions', {
      pending_sign_in_token: other,
      totp_code: wrongTotp(user.secret),
    });
  }
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const posted = page.waitForResponse((response) => response.request().method() === 'POST');
    await confirm(page, wrongTotp(user.secret));
    await posted;
    await page.waitForLoadState();
    await ready(page, info);
  }

  await expect(alert(page)).toContainText('Too many tries. You can try again in');
});

test('an Enrolment that somebody else finished ends at the first step', async ({ page }, info) => {
  const { email } = await newUser('FLOW_SECOND');
  await signInTo(page, info, 'FLOW_SECOND', email);
  await screen(page, info, 'Add an authenticator app');
  const shown = await secretOf(page);

  // Started again and confirmed elsewhere: the secret on this page is of no more use.
  const token = { pending_sign_in_token: await pendingToken('FLOW_SECOND', email) };
  const again = await api('FLOW_SECOND', '/user/second-factor', token);
  await api('FLOW_SECOND', '/user/second-factor/confirmation', {
    ...token,
    totp_code: totp(again.body['secret']!),
  });
  await confirm(page, totp(shown));

  await expect(heading(page, 'Sign in')).toBeVisible();
  await expect(alert(page)).toHaveText(ended);
});

test('the second step works with the keyboard alone', async ({ page }, info) => {
  const { email } = await newUser('FLOW_SECOND');
  const tabTo = async (target: ReturnType<Page['locator']>) => {
    for (let press = 0; press < 10; press += 1) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((element) => element === document.activeElement)) return;
    }
    await expect(target).toBeFocused();
  };
  await signInTo(page, info, 'FLOW_SECOND', email);
  await screen(page, info, 'Add an authenticator app');
  const secret = await secretOf(page);
  await tabTo(codeField(page));
  await page.keyboard.type(totp(secret));
  await page.keyboard.press('Enter');

  await screen(page, info, 'Keep your recovery codes');
  await tabTo(page.getByRole('checkbox'));
  await page.keyboard.press('Space');
  await tabTo(button(page, 'Continue'));
  await page.keyboard.press('Enter');
  await signedIn(page, 'FLOW_SECOND');
});
