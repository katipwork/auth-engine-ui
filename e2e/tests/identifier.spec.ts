// A missing email address or phone number, against a released auth-engine.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Message } from '../stack/receiver.js';
import { sessionsOf } from '../stack/tenants.js';
import { api, newPhone, newPhoneUser, newUser, totp, type Tenant } from './second-factor.js';
import {
  alert,
  env,
  expectNoToken,
  message,
  password,
  record,
  signIn,
  targetSize,
} from './support.js';

const ended = 'This sign-in has ended. Sign in again';
const wrongCode =
  'That code does not work. Check the latest one you received, or ask for a new one';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const phoneField = (page: Page) => page.getByLabel('Phone number');
const emailField = (page: Page) => page.getByLabel('Email');
const codeField = (page: Page) => page.getByLabel('6-digit code');
const send = (page: Page) => page.getByRole('button', { name: 'Send code' });
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm' });
const otherCode = (code: string) => (code === '000000' ? '111111' : '000000');

const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze()).violations;

async function inBothThemes(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['dark', 'light']) {
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    expect(await violations(page)).toEqual([]);
  }
}

const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

/** What was sent to an address or a number, so far. */
const sentTo = async (to: string) =>
  (await (
    await fetch(`${env('E2E_MESSAGES_URL')}?to=${encodeURIComponent(to)}`)
  ).json()) as Message[];

/** The token is in memory only. */
async function expectNotKept(page: Page) {
  const kept = await page.evaluate(() =>
    JSON.stringify([
      document.cookie,
      { ...localStorage },
      { ...sessionStorage },
      location.href,
      history.state,
      [...document.querySelectorAll('*')].flatMap((e) => [...e.attributes].map((a) => a.value)),
    ]),
  );
  expect(kept).not.toContain('psi_');
}

/** A User with an email address, signed in up to the screen that asks for a number. */
async function toNumber(page: Page, tenant: Tenant = 'IDENTIFIER') {
  const user = await newUser(tenant);
  await signIn(page, user.email, password, env(`E2E_${tenant}_URL`));
  await expect(heading(page, 'Add a phone number')).toBeFocused();
  return user;
}

const sessionsOfUser = async (tenant: Tenant, id: string) => {
  const [, secretKey] = JSON.parse(env(`E2E_${tenant}_KEYS`)) as string[];
  return (await sessionsOf(env('E2E_AUTH_ENGINE_URL'), secretKey!, id)).count;
};

test('a missing number is added, a wrong code first, and the Session starts', async ({
  page,
  context,
}) => {
  await page.clock.install();
  const received = record(page);
  const user = await toNumber(page);
  await expect(
    page.getByText('This account needs a phone number before you can go on'),
  ).toBeVisible();
  await inBothThemes(page);

  await phoneField(page).fill('12');
  await send(page).click();
  await expect(phoneField(page)).toHaveAccessibleDescription(
    /That number is not right\. Check it and try again$/,
  );
  await expect(phoneField(page)).toBeFocused();

  const number = newPhone();
  // As a person in Thailand types it.
  await phoneField(page).fill(number.replace('+66', '0'));
  await send(page).click();

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(
    page.getByText(`If this number can be used, we sent a code to ${number}`),
  ).toBeVisible();
  await expectNotKept(page);
  const { code } = await message(number);
  await inBothThemes(page);

  await codeField(page).fill(otherCode(code!));
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
  await expect(codeField(page)).toBeFocused();
  await inBothThemes(page);

  // Again is the first call once more.
  await page.clock.fastForward(61_000);
  const asked = page.waitForRequest('**/auth-engine/v1/user/identifiers');
  await page.getByRole('button', { name: 'Send again' }).click();
  expect((await asked).postDataJSON()).toMatchObject({ phone: number, language: 'en' });
  await expect(page.getByText(/^You can send again in (60|59) seconds$/)).toBeVisible();
  await expect(codeField(page)).toBeFocused();
  expect(await context.cookies()).toEqual([]);

  // auth-engine has not seen a minute go by, so the code in hand works.
  await codeField(page).fill(code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${env('E2E_IDENTIFIER_URL')}/account`);
  await expect(page.getByText(`Signed in as ${user.id}`)).toBeVisible();
  await expectNoToken(page, await received());
});

test('a missing address is added after a code by SMS', async ({ page }) => {
  const { phone } = await newPhoneUser('NEEDS_EMAIL');
  const holder = await newUser('NEEDS_EMAIL');
  await page.goto(`${env('E2E_NEEDS_EMAIL_URL')}/login`);
  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await phoneField(page).fill(phone);
  await send(page).click();
  await codeField(page).fill((await message(phone)).code!);
  await confirm(page).click();

  await expect(heading(page, 'Add an email address')).toBeFocused();
  await expect(
    page.getByText('This account needs an email address before you can go on'),
  ).toBeVisible();
  await expect(emailField(page)).toHaveValue('');
  await inBothThemes(page);
  await emailField(page).fill('nobody');
  await send(page).click();
  await expect(emailField(page)).toHaveAccessibleDescription(
    'Enter a full email, such as ada@example.com',
  );

  // Somebody else's: the same answer, and no code is sent to it.
  await emailField(page).fill(holder.email);
  await send(page).click();
  await expect(
    page.getByText(`If this address can be used, we sent a code to ${holder.email}`),
  ).toBeVisible();
  await codeField(page).fill('123456');
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
  expect((await sentTo(holder.email)).filter((sent) => sent.code)).toEqual([]);
  await page.getByRole('button', { name: 'Use another email' }).click();

  const email = `added-${phone.slice(1)}@example.com`;
  await emailField(page).fill(email);
  await send(page).click();
  await expect(
    page.getByText(`If this address can be used, we sent a code to ${email}`),
  ).toBeVisible();
  await codeField(page).fill((await message(email)).code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${env('E2E_NEEDS_EMAIL_URL')}/account`);
});

test('a number that somebody else holds gets the same answer, and no code', async ({ page }) => {
  const held = (await newPhoneUser('IDENTIFIER')).phone;
  await toNumber(page);
  await phoneField(page).fill(held);
  await send(page).click();

  await expect(
    page.getByText(`If this number can be used, we sent a code to ${held}`),
  ).toBeVisible();
  await codeField(page).fill('123456');
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
  expect(await sentTo(held)).toEqual([]);

  await page.getByRole('button', { name: 'Use another number' }).click();
  await expect(heading(page, 'Add a phone number')).toBeFocused();
  await expect(phoneField(page)).toHaveValue(held);
  const number = newPhone();
  await phoneField(page).fill(number);
  await send(page).click();
  await codeField(page).fill((await message(number)).code!);
  await confirm(page).click();
  await expect(page).toHaveURL(`${env('E2E_IDENTIFIER_URL')}/account`);
});

test('both are asked for, one after the other', async ({ page }) => {
  // Every first step of this release proves one of the two, so auth-engine is answered for.
  const pending = (kinds: string[]) => ({
    pending_sign_in_token: 'psi_1',
    expires_at: 'later',
    requires: 'identifier',
    missing_identifier_kinds: kinds,
  });
  const asked: object[] = [];
  await page.route('**/auth-engine/v1/sessions', (route) =>
    route.fulfill({ status: 200, json: pending(['email', 'phone']) }),
  );
  await page.route('**/auth-engine/v1/user/identifiers', (route) => {
    asked.push(route.request().postDataJSON() as object);
    return route.fulfill({
      status: 202,
      json: { identifier_id: `idn_${'0'.repeat(25)}${asked.length}` },
    });
  });
  await page.route('**/verification', (route) =>
    route.fulfill({ status: 200, json: pending(['phone']) }),
  );
  await signIn(page, 'ada@example.com');

  await expect(heading(page, 'Add an email address')).toBeFocused();
  await emailField(page).fill('new@example.com');
  await send(page).click();
  await codeField(page).fill('123456');
  await confirm(page).click();

  await expect(heading(page, 'Add a phone number')).toBeFocused();
  await expect(phoneField(page)).toHaveValue('');
  await phoneField(page).fill('+66812345678');
  await send(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(codeField(page)).toHaveValue('');
  expect(asked).toMatchObject([{ email: 'new@example.com' }, { phone: '+66812345678' }]);
});

test('an Enrolment followed by a missing number, from beginning to end', async ({
  page,
  context,
}) => {
  const user = await newUser('ENROL_IDENTIFIER');
  const received = record(page);
  await signIn(page, user.email, password, env('E2E_ENROL_IDENTIFIER_URL'));
  await expect(page.locator('.ae-qr')).toBeVisible();
  const secret = (await page.locator('.ae-secret').textContent())!;
  await codeField(page).fill(totp(secret));
  await confirm(page).click();

  // The Recovery Codes come first.
  await expect(page.locator('.ae-codes li')).toHaveCount(10);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(heading(page, 'Add a phone number')).toBeFocused();
  await expect(page.locator('.ae-codes')).toHaveCount(0);
  expect(await context.cookies()).toEqual([]);
  const number = newPhone();
  await phoneField(page).fill(number);
  await send(page).click();
  await codeField(page).fill((await message(number)).code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${env('E2E_ENROL_IDENTIFIER_URL')}/account`);
  await expect(page.getByText(`Signed in as ${user.id}`)).toBeVisible();
  await expectNoToken(page, await received());
  expect(await sessionsOfUser('ENROL_IDENTIFIER', user.id)).toBe(1);
});

test('a Pending Sign-in that ended brings the person back to the first screen', async ({
  page,
}) => {
  const user = await newUser('IDENTIFIER');
  const signedIn = page.waitForResponse('**/auth-engine/v1/sessions');
  await signIn(page, user.email, password, env('E2E_IDENTIFIER_URL'));
  const { pending_sign_in_token: token } = (await (await signedIn).json()) as {
    pending_sign_in_token: string;
  };

  // Used up elsewhere.
  const number = newPhone();
  const added = await api('IDENTIFIER', '/user/identifiers', {
    pending_sign_in_token: token,
    phone: number,
  });
  await api('IDENTIFIER', `/user/identifiers/${added.body['identifier_id']}/verification`, {
    pending_sign_in_token: token,
    code: (await message(number)).code,
  });

  await phoneField(page).fill(newPhone());
  await send(page).click();

  await expect(alert(page)).toHaveText(ended);
  await expect(emailField(page)).toBeFocused();
  await expect(emailField(page)).toHaveAccessibleDescription(ended);
});

test('the whole way works with the keyboard alone, at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const user = await newUser('IDENTIFIER');
  await page.goto(`${env('E2E_IDENTIFIER_URL')}/login`);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await page.keyboard.press('Tab');
  await page.keyboard.type(user.email);
  // Past "Forgot password?".
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.type(password);
  await page.keyboard.press('Enter');

  await expect(heading(page, 'Add a phone number')).toBeFocused();
  await fits(page);
  await page.keyboard.press('Tab');
  await expect(phoneField(page)).toBeFocused();
  const number = newPhone();
  await page.keyboard.type(number);
  await page.keyboard.press('Enter');

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await fits(page);
  await page.keyboard.press('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type((await message(number)).code!);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${env('E2E_IDENTIFIER_URL')}/account`);
});
