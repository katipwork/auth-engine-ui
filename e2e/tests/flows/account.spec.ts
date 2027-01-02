// The account page: every way of a settings flow, each with a recent sign-in and with an older
// one, and each proof.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { expect, type Locator, type Page } from '@playwright/test';
import { enrolledUser, newPhone, totp, wrongTotp } from '../second-factor.js';
import { alert, env, message } from '../support.js';
import { axe, codesOf, secretOf } from './second-step-support.js';
import { password, submit, submitButton, test } from './support.js';

type Tenant = 'ACCOUNT' | 'ACCOUNT_REQUIRED' | 'ACCOUNT_CLOSING';

const originOf = (tenant: Tenant) => env(`E2E_${tenant}_URL`);
const keysOf = (tenant: Tenant) => JSON.parse(env(`E2E_${tenant}_KEYS`)) as [string, string];
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;
const chosen = 'a password chosen anew';
const wrongAppCode = 'That code is not right. Wait for the next one in the app and try again';
const refusedCode = 'That code was not accepted. Try again';
const wrongCode =
  'That code does not work. Check the latest one you received, or ask for a new one';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const notice = (page: Page) => page.locator('#flow-notice');
const rows = (page: Page) => page.locator('.ae-rows li');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const menu = (page: Page) => page.locator('.ae-menu a');
const menuRow = (page: Page, name: string) => menu(page).filter({ hasText: name });
const codeField = (page: Page) => page.getByLabel('6-digit code');
const back = (page: Page) => link(page, 'Back to your account');
const field = (page: Page) => page.locator('.ae-field-error:not(:empty)');

async function call(
  tenant: Tenant,
  method: string,
  path: string,
  { body, token, secret }: { body?: object; token?: string; secret?: boolean } = {},
) {
  const response = await fetch(`${env('E2E_ACCOUNT_API_URL')}/v1${path}`, {
    method,
    headers: {
      'X-Auth-Engine-Key': keysOf(tenant)[secret ? 1 : 0],
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  const text = await response.text();
  return (text ? JSON.parse(text) : {}) as Record<string, string> & {
    sessions?: { id: string }[];
    identifiers?: { id: string; value: string }[];
  };
}

interface User {
  id: string;
  email: string;
}

/** A User of a test's own, made as the backend of the Tenant would. */
async function newUser(tenant: Tenant = 'ACCOUNT', body: object = { password }): Promise<User> {
  const email = newEmail();
  const { id } = await call(tenant, 'POST', '/admin/users', {
    body: { email, ...body },
    secret: true,
  });
  return { id: id!, email };
}

const sessionsOf = async (user: User, tenant: Tenant = 'ACCOUNT') =>
  (await call(tenant, 'GET', `/admin/users/${user.id}/sessions`, { secret: true })).sessions!;

/** A Session of their own, as from another device. */
const signInElsewhere = async (user: User, tenant: Tenant = 'ACCOUNT') =>
  (await call(tenant, 'POST', '/sessions', { body: { email: user.email, password } }))[
    'session_token'
  ]!;

/** Gives a User a number or another address, proved, as they would from their settings. */
async function addProved(user: User, kind: 'email' | 'phone', value: string) {
  const token = await signInElsewhere(user);
  const added = await call('ACCOUNT', 'POST', '/user/identifiers', {
    body: { [kind]: value },
    token,
  });
  const { code } = await message(value);
  await call('ACCOUNT', 'POST', `/user/identifiers/${added['identifier_id']}/verification`, {
    body: { code },
    token,
  });
  await call('ACCOUNT', 'DELETE', '/session', { token });
}

/**
 * Makes the sign-in of every Session of a User older than the ten minutes that a change asks for,
 * which no test can wait for.
 */
async function age(user: User) {
  expect(user.id).toMatch(/^usr_[a-z0-9]+$/);
  const { stdout } = await promisify(execFile)('docker', [
    ...['exec', env('E2E_DATABASE_CONTAINER'), 'psql', '-U', 'postgres', '-c'],
    `UPDATE sessions SET authenticated_at = authenticated_at - interval '11 minutes' ` +
      `WHERE user_id = '${user.id}'`,
  ]);
  expect(stdout).toMatch(/^UPDATE [1-9]/);
}

/** Waits until the script has taken over every form. */
async function ready(page: Page) {
  await page.waitForFunction(() => {
    const forms = [...document.querySelectorAll('.ae-root form')];
    return forms.every((form) => Object.keys(form).some((key) => key.startsWith('__react')));
  });
}

async function press(page: Page, target: Locator) {
  await ready(page);
  await target.click();
}

/** From the account of the application to the menu. */
async function toMenu(page: Page) {
  await expect(heading(page)).toHaveText('Your account');
  await link(page, 'Account settings').click();
  await expect(page).toHaveURL(/\/settings\?flow=flw_/);
  await expect(menu(page).first()).toBeVisible();
}

/** Signs in with a password and goes to the menu. */
async function open(page: Page, user: User, tenant: Tenant = 'ACCOUNT', secret = password) {
  await page.goto(`${originOf(tenant)}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, user.email, secret);
  await toMenu(page);
}

/** Signs in with a code sent to an address or a number. */
async function openByCode(page: Page, to: string, tenant: Tenant = 'ACCOUNT') {
  await page.goto(`${originOf(tenant)}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  const byPhone = to.startsWith('+');
  await link(page, byPhone ? 'Use a phone number instead' : 'Get a code by email instead').click();
  await expect(submitButton(page, 'Send code')).toBeVisible();
  await ready(page);
  await page.getByLabel(byPhone ? 'Phone number' : 'Email').fill(to);
  await submitButton(page, 'Send code').click();
  const { code } = await message(to);
  await codeField(page).fill(code!);
  await submitButton(page, 'Confirm').click();
  await toMenu(page);
}

async function section(page: Page, name: string) {
  await menuRow(page, name).click();
  await expect(heading(page)).toHaveText(name);
  await ready(page);
}

async function toTheMenu(page: Page) {
  await back(page).click();
  await expect(heading(page)).toHaveText('Your account');
}

/** What was done is said, and read with the heading, which has the focus. */
async function done(page: Page, said: string) {
  await expect(notice(page)).toHaveText(said);
  await expect(heading(page)).toBeFocused();
  await expect(heading(page)).toHaveAccessibleDescription(new RegExp(said));
  await ready(page);
}

const proof = (page: Page) => expect(heading(page)).toHaveText('Confirm it is you');

async function proveByPassword(page: Page, secret = password) {
  await proof(page);
  await ready(page);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await button(page, 'Confirm').click();
}

async function enterCode(page: Page, code: string) {
  await ready(page);
  await codeField(page).fill(code);
  await button(page, 'Confirm').click();
}

async function cancel(page: Page) {
  await press(page, button(page, 'Cancel'));
}

async function keepCodes(page: Page) {
  await ready(page);
  await page.getByRole('checkbox').check();
  await button(page, 'Continue').click();
}

test('the menu has a row for what there is, and each leads to its page and back', async ({
  page,
}) => {
  const user = await newUser('ACCOUNT', { password, traits: { first_name: 'Ada' } });
  await open(page, user);

  await expect(menu(page).locator('b')).toHaveText([
    'Personal details',
    'Email addresses and phone numbers',
    'Password',
    'Two-step verification',
    'Linked accounts',
    'Devices signed in',
  ]);
  await expect(menu(page).locator('small')).toHaveText([
    'Ada',
    '1 email address',
    'Set',
    'Not set up',
    'None linked',
    '1 device',
  ]);
  await axe(page);

  for (const name of [
    'Personal details',
    'Email addresses and phone numbers',
    'Two-step verification',
    'Linked accounts',
    'Devices signed in',
  ]) {
    await section(page, name);
    await axe(page);
    await toTheMenu(page);
  }
  await menuRow(page, 'Password').click();
  await expect(heading(page)).toHaveText('Change password');
  await axe(page);
});

test('a section that the address does not know is decided by the flow', async ({ page }) => {
  await open(page, await newUser());
  const flow = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${originOf('ACCOUNT')}/settings?flow=${flow}&section=nothing&form=x`);
  await expect(menu(page).first()).toBeVisible();
});

test('after a save the way back is to the menu, which says what was saved', async ({ page }) => {
  const user = await newUser('ACCOUNT', { password, traits: { first_name: 'Ada' } });
  await open(page, user);
  await section(page, 'Personal details');
  await expect(page.locator('.ae-account dd')).toHaveText([user.email]);
  await page.getByLabel('First name').fill('Augusta');
  await button(page, 'Save changes').click();
  await done(page, 'Your changes are saved');
  await toTheMenu(page);
  await expect(menuRow(page, 'Personal details').locator('small')).toHaveText('Augusta');
});

test('an address is added, made primary, changed and removed', async ({ page }) => {
  const user = await newUser();
  const added = newEmail();
  const changed = newEmail();
  await open(page, user);
  await section(page, 'Email addresses and phone numbers');
  await expect(row(page, user.email)).toContainText('Primary');
  await expect(row(page, user.email).getByRole('button')).toHaveCount(0);

  await link(page, 'Add an email address').click();
  await expect(heading(page)).toHaveText('Add an email address');
  await axe(page);
  await ready(page);
  // An address that the account has is refused, on the form, with what was typed.
  await page.getByLabel('Email').fill(user.email);
  await button(page, 'Send code').click();
  await expect(field(page)).toHaveText('This account has this address already');
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveValue(user.email);
  await axe(page);

  await ready(page);
  await page.getByLabel('Email').fill(added);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await expect(page.locator('.ae-lead')).toContainText(added);
  await expect(page.locator('.ae-countdown')).toBeVisible();
  await axe(page);
  await enterCode(page, '000000');
  await expect(field(page)).toHaveText(wrongCode);
  await enterCode(page, (await message(added)).code!);
  await expect(heading(page)).toHaveText('Email addresses and phone numbers');
  await done(page, 'Added');
  await axe(page);

  await button(page, 'Make primary').click();
  await done(page, 'Primary changed');
  await expect(row(page, added)).toContainText('Primary');

  await row(page, user.email).getByRole('link', { name: 'Change' }).click();
  await expect(heading(page)).toHaveText('Change email address');
  await expect(page.locator('.ae-lead')).toContainText(user.email);
  await ready(page);
  // Refused, and so back on "Change" for that row and not on "Add".
  await page.getByLabel('New email').fill(added);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Change email address');
  await expect(field(page)).toHaveText('This account has this address already');
  await ready(page);
  await page.getByLabel('New email').fill(changed);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await enterCode(page, (await message(changed)).code!);
  await done(page, 'Changed');
  await expect(row(page, user.email)).toHaveCount(0);

  await row(page, changed).getByRole('button', { name: 'Remove' }).click();
  await done(page, 'Removed');
  await expect(rows(page)).toHaveCount(1);
});

test('a number is added with "Cancel" at its code, and verified from its row', async ({ page }) => {
  const user = await newUser();
  const phone = newPhone();
  await open(page, user);
  await section(page, 'Email addresses and phone numbers');
  await link(page, 'Add a phone number').click();
  await ready(page);
  await page.getByLabel('Phone number').fill(phone);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await cancel(page);

  await expect(heading(page)).toHaveText('Email addresses and phone numbers');
  await expect(alert(page)).toBeEmpty();
  await expect(row(page, phone)).toContainText('Not verified');
  await axe(page);
  await press(page, row(page, phone).getByRole('button', { name: 'Verify' }));
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  // No second code within the minute: the first is the one.
  await enterCode(page, (await message(phone)).code!);
  await done(page, 'Added');
  await expect(row(page, phone)).not.toContainText('Not verified');
});

test('with an older sign-in a change waits for the password, and is then done', async ({
  page,
}) => {
  const user = await newUser();
  const other = newEmail();
  await addProved(user, 'email', other);
  await open(page, user);
  await age(user);
  await section(page, 'Email addresses and phone numbers');
  await row(page, other).getByRole('button', { name: 'Remove' }).click();

  await proof(page);
  await expect(page.locator('.ae-lead')).toHaveText(
    'Before your account is changed, enter your password or choose another way',
  );
  await expect(
    button(page, `Send a code to your email ${user.email[0]}***@example.com`),
  ).toBeVisible();
  await axe(page);
  await cancel(page);
  await expect(heading(page)).toHaveText('Email addresses and phone numbers');
  await expect(row(page, other)).toBeVisible();

  await row(page, other).getByRole('button', { name: 'Remove' }).click();
  await proveByPassword(page, 'not the password');
  await expect(field(page)).toHaveText('That password is not right');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await axe(page);
  await proveByPassword(page);
  // With no second press.
  await done(page, 'Removed');
  await expect(row(page, other)).toHaveCount(0);
});

test('a change of an address with an older sign-in is proved by a code by email', async ({
  page,
}) => {
  const user = await newUser();
  const other = newEmail();
  await open(page, user);
  await age(user);
  await section(page, 'Email addresses and phone numbers');
  await link(page, 'Add an email address').click();
  await ready(page);
  await page.getByLabel('Email').fill(other);
  await button(page, 'Send code').click();

  await proof(page);
  const part = `${user.email[0]}***@example.com`;
  await press(page, button(page, `Send a code to your email ${part}`));
  await expect(page.locator('.ae-lead')).toHaveText(`We sent a 6-digit code to ${part}`);
  await expect(page.locator('.ae-countdown')).toBeVisible();
  await axe(page);
  await enterCode(page, '000000');
  await expect(field(page)).toHaveText(wrongCode);
  await cancel(page);
  await expect(heading(page)).toHaveText('Email addresses and phone numbers');

  await link(page, 'Add an email address').click();
  await ready(page);
  const second = newEmail();
  await page.getByLabel('Email').fill(second);
  await button(page, 'Send code').click();
  await proof(page);
  await press(page, button(page, `Send a code to your email ${part}`));
  // Asked for again within the minute, which is not refused: the latest code proves.
  await expect(page.locator('.ae-lead')).toHaveText(`We sent a 6-digit code to ${part}`);
  await enterCode(page, (await message(user.email)).code!);
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await expect(page.locator('.ae-lead')).toContainText(second);
});

test('a code by email and a code by SMS prove a person, and the change is done', async ({
  page,
  browser,
}) => {
  const user = await newUser();
  await open(page, user);
  await age(user);
  await section(page, 'Email addresses and phone numbers');
  await link(page, 'Add an email address').click();
  await ready(page);
  const other = newEmail();
  await page.getByLabel('Email').fill(other);
  await button(page, 'Send code').click();
  await proof(page);
  const part = `${user.email[0]}***@example.com`;
  await press(page, button(page, `Send a code to your email ${part}`));
  await enterCode(page, (await message(user.email)).code!);
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await enterCode(page, (await message(other)).code!);
  await done(page, 'Added');

  // A person who has a number and nothing else.
  const context = await browser.newContext();
  const second = await context.newPage();
  const phone = newPhone();
  const { id } = await call('ACCOUNT', 'POST', '/admin/users', { body: { phone }, secret: true });
  await openByCode(second, phone);
  await age({ id: id!, email: '' });
  await section(second, 'Email addresses and phone numbers');
  await link(second, 'Add an email address').click();
  await ready(second);
  const address = newEmail();
  await second.getByLabel('Email').fill(address);
  await button(second, 'Send code').click();
  await proof(second);
  await expect(second.getByLabel('Password', { exact: true })).toHaveCount(0);
  await press(second, button(second, `Send a code to your phone +*******${phone.slice(-4)}`));
  // The second message to the number: that of signing in was the first, a minute or less ago.
  await enterCode(second, (await message(phone, 'en', 2)).code!);
  await expect(heading(second)).toHaveText('Enter the 6-digit code');
  await context.close();
});

test('a password is changed, and the other devices are signed out', async ({ page }) => {
  const user = await newUser();
  await signInElsewhere(user);
  await open(page, user);
  await menuRow(page, 'Password').click();
  await ready(page);

  await page.getByLabel('Current password').fill('not the password');
  await page.getByLabel('New password').fill(chosen);
  await button(page, 'Change password').click();
  await expect(field(page)).toHaveText('Your current password is not right');
  await expect(page.getByLabel('Current password')).toBeFocused();
  await axe(page);

  await ready(page);
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password').fill('short');
  await button(page, 'Change password').click();
  await expect(field(page)).toHaveText(/at least 8/i);
  await page.getByLabel('New password').fill(chosen);
  await button(page, 'Change password').click();
  await done(page, 'Your password is changed');
  expect(await sessionsOf(user)).toHaveLength(1);
});

test('with an older sign-in a password is changed with no proof', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await age(user);
  await menuRow(page, 'Password').click();
  await ready(page);
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password').fill(chosen);
  await button(page, 'Change password').click();
  await done(page, 'Your password is changed');
});

for (const recent of [true, false]) {
  test(`a first password is set, with ${recent ? 'a recent' : 'an older'} sign-in`, async ({
    page,
  }) => {
    const user = await newUser('ACCOUNT', {});
    await openByCode(page, user.email);
    if (!recent) await age(user);
    await expect(menuRow(page, 'Password').locator('small')).toHaveText('Not set');
    await menuRow(page, 'Password').click();
    await expect(heading(page)).toHaveText('Set a password');
    await expect(page.locator('.ae-lead')).toContainText(user.email);
    await axe(page);
    await ready(page);
    await page.getByLabel('New password').fill(chosen);
    await button(page, 'Set a password').click();
    if (!recent) {
      await proof(page);
      await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
      const part = `${user.email[0]}***@example.com`;
      await press(page, button(page, `Send a code to your email ${part}`));
      await enterCode(page, (await message(user.email, 'en', 2)).code!);
    }
    await done(page, 'Your password is set');
    await expect(heading(page)).toHaveText('Change password');
  });
}

test('an authenticator app is added, its codes made anew, and it is removed', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await section(page, 'Two-step verification');
  await press(page, button(page, 'Add an authenticator app'));
  await expect(heading(page)).toHaveText('Add an authenticator app');
  await expect(page.locator('.ae-lead')).toHaveText(
    'Use an app such as Google Authenticator or 1Password',
  );
  await axe(page);
  await cancel(page);
  await expect(heading(page)).toHaveText('Two-step verification');

  await press(page, button(page, 'Add an authenticator app'));
  await expect(page.locator('.ae-secret')).toBeVisible();
  const secret = (await secretOf(page)).replaceAll(/\s/g, '');
  await enterCode(page, wrongTotp(secret));
  await expect(field(page)).toContainText('That code is not right');
  await enterCode(page, totp(secret, -1));
  await expect(page.locator('.ae-codes li')).toHaveCount(10);
  await axe(page);
  const first = await codesOf(page);
  await keepCodes(page);
  await done(page, 'Two-step verification is on');
  await expect(row(page, 'Recovery codes')).toContainText('10 of 10 left');
  await axe(page);

  // With a recent sign-in, at once.
  await button(page, 'New codes').click();
  await expect(page.locator('.ae-codes li')).toHaveCount(10);
  expect(await codesOf(page)).not.toEqual(first);
  await keepCodes(page);
  await done(page, 'Your new recovery codes are ready to use');

  // With an older one, the code of the app.
  await age(user);
  await button(page, 'New codes').click();
  await proof(page);
  await expect(page.locator('.ae-lead')).toContainText('open your authenticator app');
  await axe(page);
  await enterCode(page, wrongTotp(secret));
  await expect(field(page)).toHaveText(wrongAppCode);
  await enterCode(page, totp(secret));
  await expect(page.locator('.ae-codes li')).toHaveCount(10);
  const codes = await codesOf(page);
  await keepCodes(page);
  await done(page, 'Your new recovery codes are ready to use');

  // And a Recovery Code, whose form stays after one that is mistyped.
  await age(user);
  await button(page, 'Stop using it').click();
  await proof(page);
  await link(page, 'Lost your authenticator app? Use a recovery code').click();
  await ready(page);
  await axe(page);
  await page.getByLabel('Recovery code').fill('AAAAA-AAAAA-AAAAA');
  await button(page, 'Confirm').click();
  await expect(page.getByLabel('Recovery code')).toBeFocused();
  await expect(field(page)).toHaveText(refusedCode);
  await ready(page);
  await page.getByLabel('Recovery code').fill(codes[0]!);
  await button(page, 'Confirm').click();
  await done(page, 'Two-step verification is off');
});

test('under a required second step there is no way to stop, and the page says why', async ({
  page,
}) => {
  const user = await enrolledUser('ACCOUNT_REQUIRED', -1);
  // Required: no way to stop, and the page says why.
  await page.goto(`${originOf('ACCOUNT_REQUIRED')}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, user.email);
  await ready(page);
  await enterCode(page, totp(user.secret));
  await toMenu(page);
  await section(page, 'Two-step verification');
  await expect(page.locator('.ae-lead')).toContainText('so it cannot be stopped');
  await expect(button(page, 'Stop using it')).toHaveCount(0);
  await axe(page);
});

test('an app is removed at once with a recent sign-in', async ({ page }) => {
  await open(page, await newUser());
  await section(page, 'Two-step verification');
  await press(page, button(page, 'Add an authenticator app'));
  await expect(page.locator('.ae-secret')).toBeVisible();
  await enterCode(page, totp((await secretOf(page)).replaceAll(/\s/g, '')));
  await keepCodes(page);
  await done(page, 'Two-step verification is on');

  await button(page, 'Stop using it').click();
  await done(page, 'Two-step verification is off');
  await expect(button(page, 'Add an authenticator app')).toBeVisible();
});

test('a second press does not send a form again', async ({ page }) => {
  const user = await newUser();
  await signInElsewhere(user);
  await open(page, user);
  await section(page, 'Devices signed in');
  const posted: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/browser/flows/')) {
      posted.push(request.url());
    }
  });
  await button(page, 'Sign out').dblclick();
  await done(page, 'That device is signed out');
  await expect(alert(page)).toBeEmpty();
  expect(posted).toHaveLength(1);
});

test('with an older sign-in the Traits are saved', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await age(user);
  await section(page, 'Personal details');
  await page.getByLabel('First name').fill('Augusta');
  await button(page, 'Save changes').click();
  await done(page, 'Your changes are saved');
});

test('a Recovery Code given as a proof shows the one made in its place', async ({ page }) => {
  const user = await enrolledUser('ACCOUNT_REQUIRED', -1);
  await page.goto(`${originOf('ACCOUNT_REQUIRED')}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, user.email);
  await ready(page);
  await enterCode(page, totp(user.secret));
  await toMenu(page);
  await age(user);
  await section(page, 'Email addresses and phone numbers');
  await link(page, 'Add an email address').click();
  await ready(page);
  const other = newEmail();
  await page.getByLabel('Email').fill(other);
  await button(page, 'Send code').click();
  await proof(page);
  await link(page, 'Lost your authenticator app? Use a recovery code').click();
  await ready(page);
  await page.getByLabel('Recovery code').fill(user.recoveryCodes[0]!);
  await button(page, 'Confirm').click();

  await expect(page.locator('.ae-codes li')).toHaveCount(1);
  await expect(heading(page)).toHaveText('Keep your new recovery code');
  await axe(page);
  await keepCodes(page);
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await enterCode(page, (await message(other)).code!);
  await done(page, 'Added');
});

test('an app is added after a proof by password', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await age(user);
  await section(page, 'Two-step verification');
  await press(page, button(page, 'Add an authenticator app'));
  await proveByPassword(page);
  await expect(heading(page)).toHaveText('Add an authenticator app');
});

const atProvider = async (page: Page, email: string, answer = 'Allow') => {
  await expect(page).toHaveURL(new RegExp(`^${env('E2E_ACCOUNT_ISSUER')}/authorize\\?`));
  await page.getByLabel('Account').fill(email);
  await page.getByRole('button', { name: answer, exact: true }).click();
};

test('an account at a provider is linked, refused and unlinked', async ({ page }) => {
  const user = await newUser();
  const there = newEmail();
  await open(page, user);
  await section(page, 'Linked accounts');
  await button(page, 'Link').click();
  await atProvider(page, there, 'Refuse');
  await expect(heading(page)).toHaveText('Linked accounts');
  await expect(alert(page)).toHaveText('You did not continue there');
  await axe(page);

  await press(page, button(page, 'Link'));
  await atProvider(page, there);
  await done(page, 'The account is linked');
  await expect(row(page, 'LINE')).toContainText(there);
  await axe(page);

  await button(page, 'Unlink').click();
  await done(page, 'The account is unlinked');
  await expect(row(page, 'LINE')).toContainText('Not linked');
});

test('with an older sign-in the proof goes on to the provider', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await age(user);
  await section(page, 'Linked accounts');
  await button(page, 'Link').click();
  await proveByPassword(page);
  await atProvider(page, newEmail());
  await done(page, 'The account is linked');
});

test('a person with no password proves themself at their provider', async ({ page }) => {
  const user = await newUser('ACCOUNT', {});
  const there = newEmail();
  await openByCode(page, user.email);
  await section(page, 'Linked accounts');
  await button(page, 'Link').click();
  await atProvider(page, there);
  await done(page, 'The account is linked');
  await age(user);
  await button(page, 'Unlink').click();

  await proof(page);
  await press(page, button(page, 'Confirm with LINE'));
  await atProvider(page, newEmail());
  await expect(alert(page)).toHaveText('That is not an account linked to yours');
  await axe(page);
  await press(page, button(page, 'Confirm with LINE'));
  await atProvider(page, there);
  await done(page, 'The account is unlinked');
});

test('a person who can give no proof is told to sign in again', async ({ page }) => {
  const user = await newUser('ACCOUNT_CLOSING', {});
  await openByCode(page, user.email, 'ACCOUNT_CLOSING');
  await age(user);
  // No password, no provider linked, and codes that the Tenant no longer signs in by.
  await call('ACCOUNT_CLOSING', 'PATCH', '/admin/tenant/configuration', {
    body: { email_code_sign_in: 'disabled' },
    secret: true,
  });
  await section(page, 'Two-step verification');
  await press(page, button(page, 'Add an authenticator app'));
  await proof(page);
  await expect(page.locator('.ae-lead')).toHaveText(
    'To make this change, sign out and sign in again',
  );
  await expect(page.getByRole('button')).toHaveText(['Cancel']);
  await axe(page);
  await cancel(page);
  await expect(heading(page)).toHaveText('Two-step verification');
});

test('the last way to sign in is not removed', async ({ page }) => {
  const user = await newUser();
  const other = newEmail();
  await addProved(user, 'email', other);
  await open(page, user);
  await section(page, 'Email addresses and phone numbers');

  // Made the only one elsewhere, while this page still offers to remove it.
  const token = await signInElsewhere(user);
  const { identifiers } = await call('ACCOUNT', 'GET', '/user', { token });
  const idOf = (value: string) => identifiers!.find((one) => one.value === value)!.id;
  await call('ACCOUNT', 'POST', `/user/identifiers/${idOf(other)}/primary`, { token });
  await call('ACCOUNT', 'DELETE', `/user/identifiers/${idOf(user.email)}`, { token });

  await row(page, other).getByRole('button', { name: 'Remove' }).click();
  await expect(alert(page)).toHaveText('This is your only way to sign in, so it cannot be removed');
  await expect(row(page, other)).toBeVisible();
  await axe(page);
});

for (const recent of [true, false]) {
  test(`another device is signed out, and then all, with ${
    recent ? 'a recent' : 'an older'
  } sign-in`, async ({ page }) => {
    const user = await newUser();
    await signInElsewhere(user);
    await open(page, user);
    if (!recent) await age(user);
    await section(page, 'Devices signed in');
    await expect(rows(page)).toHaveCount(2);
    await expect(row(page, 'This device')).toContainText('Chrome on Windows');
    await expect(row(page, 'This device').getByRole('button')).toHaveCount(0);
    await axe(page);
    await button(page, 'Sign out').click();
    await done(page, 'That device is signed out');
    await expect(rows(page)).toHaveCount(1);

    await button(page, 'Sign out everywhere').click();
    await expect(page).not.toHaveURL(/\/settings/);
    expect(await sessionsOf(user)).toHaveLength(0);
  });
}

test('a device that is signed out already is said to be', async ({ page }) => {
  const user = await newUser();
  const token = await signInElsewhere(user);
  await open(page, user);
  await section(page, 'Devices signed in');
  await call('ACCOUNT', 'DELETE', '/session', { token });
  await button(page, 'Sign out').click();
  await expect(alert(page)).toHaveText('That device is signed out already');
  await expect(heading(page)).toBeFocused();
  await axe(page);
});

for (const recent of [true, false]) {
  test(`an application is no longer let in, with ${
    recent ? 'a recent' : 'an older'
  } sign-in`, async ({ page }) => {
    const user = await newUser();
    await page.goto(`${env('E2E_CONSENT_APP_URL')}/enter?client=Ledger&scope=openid%20email`);
    await expect(page.locator('.ae-show')).toBeVisible();
    await submit(page, user.email);
    await press(page, button(page, 'Allow'));
    await expect(page.getByRole('heading', { name: 'Inside' })).toBeVisible();
    await page.goto(`${originOf('ACCOUNT')}/account`);
    await toMenu(page);
    if (!recent) await age(user);
    await expect(menuRow(page, 'Applications you allowed').locator('small')).toHaveText(
      '1 application',
    );
    await section(page, 'Applications you allowed');
    await expect(row(page, 'Ledger')).toContainText('Can see who you are and your email address');
    await axe(page);
    await button(page, 'Remove access').click();
    await done(page, 'Access is removed');
    await expect(page.locator('.ae-lead')).toHaveText('No application has access');
    await toTheMenu(page);
    await expect(menuRow(page, 'Applications you allowed')).toHaveCount(0);
  });
}

test('the account page is in Thai', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  const flowOf = `${originOf('ACCOUNT')}/v1/tenants/`;
  const tenant = new URL(
    (await page.request.get(`${originOf('ACCOUNT')}/settings`, { maxRedirects: 0 })).headers()[
      'location'
    ]!,
    originOf('ACCOUNT'),
  ).pathname.split('/')[3];
  await page.goto(`${flowOf}${tenant}/browser/settings?language=th`);
  await expect(page.locator('.ae-sign-in')).toHaveAttribute('lang', 'th');
  await expect(heading(page)).toHaveText('บัญชีของคุณ');
  await menuRow(page, 'อุปกรณ์ที่เข้าสู่ระบบ').click();
  await expect(row(page, 'เครื่องนี้')).toContainText('Chrome บน Windows');
  await axe(page);
});

test('with an older sign-in an address is verified, made primary and changed after a proof', async ({
  page,
}) => {
  const user = await newUser();
  const other = newEmail();
  const token = await signInElsewhere(user);
  await call('ACCOUNT', 'POST', '/user/identifiers', { body: { email: other }, token });
  await call('ACCOUNT', 'DELETE', '/session', { token });
  await message(other);
  await open(page, user);
  await section(page, 'Email addresses and phone numbers');

  await age(user);
  await press(page, row(page, other).getByRole('button', { name: 'Verify' }));
  await proveByPassword(page);
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  // No second code within the minute: the first is the one.
  await enterCode(page, (await message(other)).code!);
  await done(page, 'Added');

  await age(user);
  await row(page, other).getByRole('button', { name: 'Make primary' }).click();
  await proveByPassword(page);
  await done(page, 'Primary changed');

  await age(user);
  const changed = newEmail();
  await row(page, user.email).getByRole('link', { name: 'Change' }).click();
  await ready(page);
  await page.getByLabel('New email').fill(changed);
  await button(page, 'Send code').click();
  await proveByPassword(page);
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await enterCode(page, (await message(changed)).code!);
  await done(page, 'Changed');
});

test('an address that is removed already is said to be', async ({ page }) => {
  const user = await newUser();
  const other = newEmail();
  await addProved(user, 'email', other);
  await open(page, user);
  await section(page, 'Email addresses and phone numbers');

  const token = await signInElsewhere(user);
  const me = await call('ACCOUNT', 'GET', '/user', { token });
  const { id } = me.identifiers!.find((one) => one.value === other)!;
  await call('ACCOUNT', 'DELETE', `/user/identifiers/${id}`, { token });

  await row(page, other).getByRole('button', { name: 'Remove' }).click();
  await expect(alert(page)).toHaveText('It is removed already');
  await expect(heading(page)).toHaveText('Email addresses and phone numbers');
  await expect(row(page, other)).toHaveCount(0);
  await axe(page);
});

test('an app that is removed already is said to be', async ({ page }) => {
  const user = await newUser();
  await open(page, user);
  await section(page, 'Two-step verification');
  await press(page, button(page, 'Add an authenticator app'));
  await expect(page.locator('.ae-secret')).toBeVisible();
  await enterCode(page, totp((await secretOf(page)).replaceAll(/\s/g, '')));
  await keepCodes(page);
  await done(page, 'Two-step verification is on');

  await call('ACCOUNT', 'DELETE', `/admin/users/${user.id}/second-factor`, { secret: true });

  await button(page, 'Stop using it').click();
  await expect(alert(page)).toHaveText('The authenticator app is removed already');
  await expect(button(page, 'Add an authenticator app')).toBeVisible();
  await axe(page);
});

test('access that is removed already is said to be', async ({ page }) => {
  const user = await newUser();
  await page.goto(`${env('E2E_CONSENT_APP_URL')}/enter?client=Rota&scope=openid%20email`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, user.email);
  await press(page, button(page, 'Allow'));
  await expect(page.getByRole('heading', { name: 'Inside' })).toBeVisible();
  await page.goto(`${originOf('ACCOUNT')}/account`);
  await toMenu(page);
  await section(page, 'Applications you allowed');

  const consents = `/admin/users/${user.id}/oauth2/consents`;
  const { consents: given } = (await call('ACCOUNT', 'GET', consents, {
    secret: true,
  })) as unknown as { consents: { client: { client_id: string } }[] };
  await call('ACCOUNT', 'DELETE', `${consents}/${given[0]!.client.client_id}`, { secret: true });

  await button(page, 'Remove access').click();
  await expect(alert(page)).toHaveText('That access is removed already');
  await expect(page.locator('.ae-lead')).toHaveText('No application has access');
  await axe(page);
});

test('an account that another user has linked is not linked', async ({ page, browser }) => {
  const there = newEmail();
  await open(page, await newUser());
  await section(page, 'Linked accounts');
  await button(page, 'Link').click();
  await atProvider(page, there);
  await done(page, 'The account is linked');

  const context = await browser.newContext();
  const second = await context.newPage();
  await open(second, await newUser());
  await section(second, 'Linked accounts');
  await button(second, 'Link').click();
  await atProvider(second, there);
  await expect(heading(second)).toHaveText('Linked accounts');
  await expect(alert(second)).toHaveText('That account is linked to another user here');
  await axe(second);
  await context.close();
});

test('a Recovery Code that is mistyped at a sign-in leaves its form', async ({ page }) => {
  const user = await enrolledUser('ACCOUNT_REQUIRED');
  await page.goto(`${originOf('ACCOUNT_REQUIRED')}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, user.email);
  await link(page, 'Lost your authenticator app? Use a recovery code').click();
  await ready(page);
  await page.getByLabel('Recovery code').fill('AAAAA-AAAAA-AAAAA');
  await button(page, 'Confirm').click();
  await expect(page).not.toHaveURL(/way=/);
  await expect(page.getByLabel('Recovery code')).toBeFocused();
  await expect(codeField(page)).toHaveCount(0);
});
