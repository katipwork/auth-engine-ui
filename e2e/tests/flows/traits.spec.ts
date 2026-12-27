// The fields of a Tenant's Traits: at signing up, and after a sign-in of somebody who lacks a
// required one. Against auth-engine 0.6.0 or newer, with a script and without one.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { newPhone } from '../second-factor.js';
import {
  alert,
  env,
  listsTraits,
  message,
  needsTraits,
  notAvailable as cannotSignIn,
  targetSize,
} from '../support.js';
import { expectLogged, hasScript, password, submit, test } from './support.js';

test.skip(() => !listsTraits(), needsTraits);

type Tenant = 'NAMES' | 'KINDS' | 'LIST';

const originOf = (tenant: Tenant) => env(`E2E_TRAITS_${tenant}_URL`);
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const email = (page: Page) => page.locator('input[name=email]');
const passwordField = (page: Page) => page.getByLabel('Password', { exact: true });
// By the name of the input: a label that is marked holds the mark too.
const trait = (page: Page, name: string) => page.locator(`[name="traits.${name}"]`);

/** Waits until the script has taken over the form, where there is one. */
async function ready(page: Page, info: TestInfo) {
  if (hasScript(info)) await expect(page.locator('form[novalidate]').first()).toBeVisible();
}

async function begin(page: Page, info: TestInfo, tenant: Tenant, language?: 'th') {
  const thai = `/v1/tenants/${env(`E2E_TRAITS_${tenant}_TENANT`)}/browser/sign-up?language=th`;
  await page.goto(`${originOf(tenant)}${language ? thai : '/signup'}`);
  await expect(page).toHaveURL(/\/signup\?flow=flw_/);
  await ready(page, info);
}

/** Whether the field was refused: it has the focus, and what was said is read with it. */
async function refused(field: Locator, said: string) {
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(new RegExp(said.replaceAll('.', '\\.')));
}

/** The Traits that auth-engine keeps of the person who is signed in on this page. */
async function traitsOf(page: Page, tenant: Tenant) {
  await expect(heading(page)).toHaveText('Your account');
  const id = (await page.getByText(/^Signed in as /).textContent())!.split(' ').at(-1)!;
  const response = await fetch(`${env('E2E_TRAITS_API_URL')}/v1/admin/users/${id}`, {
    headers: { 'X-Auth-Engine-Key': env(`E2E_TRAITS_${tenant}_KEY`) },
  });
  return ((await response.json()) as { traits: Record<string, unknown> }).traits;
}

/** The code that was sent, and on to the account. */
async function confirm(page: Page, to: string, name = 'Confirm and go on') {
  await expect(heading(page)).toHaveText(/6/);
  await page.locator('input[name=code]').fill((await message(to, 'en')).code!);
  await button(page, name).click();
}

/** In both themes. axe is a script of the page, so it runs only where the page takes one. */
async function axe(page: Page, info: TestInfo) {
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

test('a person gives a name and a date of birth, with nothing added', async ({ page }, info) => {
  const address = newEmail();
  await begin(page, info, 'NAMES');

  // Under the fields of the way, in the order of the flow, marked where required.
  const names = await page
    .locator('.ae-field input')
    .evaluateAll((all) => all.map((one) => one.getAttribute('name')));
  expect(names).toEqual([
    'email',
    'password',
    'traits.first_name',
    'traits.last_name',
    'traits.birthdate',
  ]);
  await expect(page.getByLabel('First name')).toHaveAttribute('required', '');
  await expect(page.getByLabel('Last name')).toHaveAttribute('required', '');
  await expect(page.getByLabel('Date of birth')).not.toHaveAttribute('required');
  await expect(page.getByLabel('Date of birth')).toHaveAttribute('type', 'date');
  await expect(page.getByText('ค.ศ.')).toHaveCount(0);
  await axe(page, info);

  await email(page).fill(address);
  await passwordField(page).fill(password);
  await trait(page, 'first_name').fill('Ada');
  await trait(page, 'last_name').fill('Lovelace');
  await trait(page, 'birthdate').fill('1990-12-10');
  await button(page, 'Create account').click();
  await confirm(page, address);

  expect(await traitsOf(page, 'NAMES')).toEqual({
    first_name: 'Ada',
    last_name: 'Lovelace',
    birthdate: '1990-12-10',
  });
});

for (const way of ['email', 'phone'] as const) {
  test(`the fields are asked for with a code by ${way} too`, async ({ page }, info) => {
    const to = way === 'email' ? newEmail() : newPhone();
    await begin(page, info, 'NAMES');
    const chosen = way === 'email' ? 'Sign up without a password' : 'Use a phone number instead';
    await link(page, chosen).click();
    await ready(page, info);
    await page.locator(`input[name=${way}]`).fill(to);
    await trait(page, 'first_name').fill('Ada');
    await trait(page, 'last_name').fill('Lovelace');
    await button(page, 'Send code').click();
    await confirm(page, to);

    expect(await traitsOf(page, 'NAMES')).toEqual({ first_name: 'Ada', last_name: 'Lovelace' });
  });
}

test('each kind of Trait has its field, named by the application and the schema', async ({
  page,
}, info) => {
  await begin(page, info, 'KINDS');

  await expect(page.getByLabel('Nick name')).toHaveAccessibleDescription('What we call you');
  await expect(page.getByLabel('Member code')).toHaveAttribute('type', 'text');
  await expect(page.getByLabel('Member code')).not.toHaveAttribute('pattern');
  await expect(page.getByLabel('Handle')).toHaveAttribute('pattern', '^[a-z]+$');
  await expect(page.getByLabel('Work email')).toHaveAttribute('type', 'email');
  await expect(page.getByLabel('Website')).toHaveAttribute('type', 'url');
  await expect(page.getByLabel('Seen at')).toHaveAccessibleDescription(/YYYY-MM-DDTHH:MM:SS/);
  await expect(page.getByLabel('Birthday')).toHaveAttribute('type', 'date');
  await expect(page.getByLabel('Age')).toHaveAttribute('step', '1');
  await expect(page.getByLabel('Weight')).toHaveAttribute('step', '0.5');
  await expect(trait(page, 'shirt_size')).toHaveValue('M');
  await expect(trait(page, 'shirt_size').locator('option')).toHaveText(['', 'Small', 'M', 'L']);
  // The words of the Tenant are words, never markup.
  await expect(page.getByRole('checkbox', { name: 'Send me <b>news</b>' })).toBeChecked();
  await expect(page.locator('.ae-card b')).toHaveCount(0);
  await expect(trait(page, 'has_pet').locator('option')).toHaveText(['', 'Yes', 'No']);
  await expect(trait(page, 'has_pet')).toHaveAttribute('required', '');
  await expect(page.getByRole('checkbox', { name: 'I accept the terms' })).toHaveAttribute(
    'required',
    '',
  );
  await axe(page, info);
});

test('the Thai page has the words of the application, and the year of its dates', async ({
  page,
}, info) => {
  await begin(page, info, 'KINDS', 'th');

  await expect(page.locator('.ae-sign-in')).toHaveAttribute('lang', 'th');
  await expect(page.getByLabel('ชื่อเล่น')).toBeVisible();
  await expect(page.getByLabel('ไซซ์เสื้อ')).toBeVisible();
  await expect(trait(page, 'shirt_size').locator('option').nth(1)).toHaveText('เล็ก');
  await expect(trait(page, 'has_pet').locator('option')).toHaveText(['', 'ใช่', 'ไม่ใช่']);
  await expect(page.getByLabel('Birthday')).toHaveAccessibleDescription('ใช้ปี ค.ศ.');
  await axe(page, info);
});

test('every kind is taken, and kept as its type', async ({ page }, info) => {
  const address = newEmail();
  await begin(page, info, 'KINDS');
  await email(page).fill(address);
  await passwordField(page).fill(password);
  const typed = {
    nickname: 'Addie',
    member_code: 'a1',
    handle: 'ada',
    work_email: 'ada@work.example',
    website: 'https://ada.example',
    seen_at: '2026-01-31T14:30:00+07:00',
    born: '1990-12-10',
    age: '36',
    weight: '55.5',
  };
  for (const [name, value] of Object.entries(typed)) await trait(page, name).fill(value);
  await trait(page, 'shirt_size').selectOption('S');
  await trait(page, 'newsletter').uncheck();
  await trait(page, 'has_pet').selectOption('false');
  await trait(page, 'terms').check();
  await button(page, 'Create account').click();
  await confirm(page, address);

  expect(await traitsOf(page, 'KINDS')).toEqual({
    ...typed,
    age: 36,
    weight: 55.5,
    shirt_size: 'S',
    has_pet: false,
    terms: true,
  });
});

// The browser cannot judge this one, so what is said is what auth-engine answered.
test('a wrong value is said under its field, and the others are kept', async ({ page }, info) => {
  const address = newEmail();
  await begin(page, info, 'KINDS');
  await email(page).fill(address);
  await passwordField(page).fill(password);
  await trait(page, 'nickname').fill('Ada');
  await trait(page, 'member_code').fill('none');
  await trait(page, 'born').fill('1990-12-10');
  await trait(page, 'shirt_size').selectOption('');
  await trait(page, 'newsletter').uncheck();
  await trait(page, 'has_pet').selectOption('true');
  await trait(page, 'terms').check();
  await button(page, 'Create account').click();

  await refused(trait(page, 'member_code'), 'This was not accepted. Check it and try again');
  await expect(alert(page)).toBeEmpty();
  await ready(page, info);
  await expect(email(page)).toHaveValue(address);
  await expect(passwordField(page)).toHaveValue('');
  await expect(trait(page, 'nickname')).toHaveValue('Ada');
  await expect(trait(page, 'member_code')).toHaveValue('none');
  await expect(trait(page, 'born')).toHaveValue('1990-12-10');
  // Left empty and unticked, though the schema has a first value for both.
  await expect(trait(page, 'shirt_size')).toHaveValue('');
  await expect(trait(page, 'newsletter')).not.toBeChecked();
  await expect(trait(page, 'has_pet')).toHaveValue('true');
  await expect(trait(page, 'terms')).toBeChecked();
  await axe(page, info);
});

test('with a script, what is wrong is said before the form is sent', async ({ page }, info) => {
  test.skip(!hasScript(info), 'the script');
  const posted: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posted.push(request.url());
  });
  await begin(page, info, 'KINDS');
  await email(page).fill(newEmail());
  await passwordField(page).fill(password);
  // Longer than the schema takes, which the input does not cut short.
  await trait(page, 'nickname').fill('Augusta');
  await button(page, 'Create account').click();
  await refused(trait(page, 'nickname'), 'Use 2 to 5 characters');
  await expect(trait(page, 'has_pet')).toHaveAccessibleDescription('Choose one from the list');
  await expect(trait(page, 'terms')).toHaveAccessibleDescription('Tick this box to go on');

  // Five emoji are five characters to auth-engine.
  await trait(page, 'nickname').fill('😀😀😀😀😀');
  await trait(page, 'has_pet').selectOption('true');
  await trait(page, 'terms').check();
  await trait(page, 'age').fill('2');
  await button(page, 'Create account').click();
  await refused(trait(page, 'age'), 'Enter a whole number from 13 to 120');
  await expect(trait(page, 'nickname')).not.toHaveAttribute('aria-invalid');

  // Half a date would be sent as no date at all.
  await trait(page, 'age').fill('20');
  await trait(page, 'born').press('1');
  await button(page, 'Create account').click();
  await refused(trait(page, 'born'), 'Enter a full date');
  expect(posted).toEqual([]);
});

test('a phone number and a field are both checked before an SMS is sent', async ({
  page,
}, info) => {
  test.skip(!hasScript(info), 'the script');
  const phone = newPhone();
  await begin(page, info, 'NAMES');
  await link(page, 'Use a phone number instead').click();
  await ready(page, info);
  await page.locator('input[name=phone]').fill(phone.replace('+66', '0'));
  await button(page, 'Send code').click();

  await refused(trait(page, 'first_name'), 'Fill in this field');
  await trait(page, 'first_name').fill('Ada');
  await trait(page, 'last_name').fill('Lovelace');
  await button(page, 'Send code').click();
  await confirm(page, phone);
  await expect(heading(page)).toHaveText('Your account');
});

test('where a required Trait cannot be in a form, signing up is not available', async ({
  page,
}) => {
  await page.goto(`${originOf('LIST')}/signup`);

  await expect(alert(page)).toHaveText('Signing up is not available');
  await expect(page.locator('input:not([type=hidden])')).toHaveCount(0);
  await expect(button(page, 'Continue with Google')).toBeVisible();
  await expect(link(page, 'Sign in')).toBeVisible();
  await expectLogged('traits-list', 'it requires what no form can carry, "traits.tags"');
});

// The step `traits`, of a Tenant that asks at sign-in for what is required.
const owing = () => env('E2E_PROVIDERS_TRAITS_URL');
const more = 'A little more about you';
const known = (name: string, info: TestInfo) => `${name}-${info.project.name}@example.com`;

/** Somebody new, at the provider of the tests. */
async function withProvider(page: Page) {
  await button(page, 'Continue with LINE').click();
  await expect(page).toHaveURL(new RegExp(`^${env('E2E_PROVIDERS_ISSUER')}/authorize\\?`));
  await page.getByLabel('Account').fill(newEmail());
  await button(page, 'Allow').click();
}

async function answer(page: Page, info: TestInfo) {
  await expect(heading(page)).toHaveText(more);
  await ready(page, info);
  await trait(page, 'first_name').fill('Grace');
  await trait(page, 'birthdate').fill('1906-12-09');
  await button(page, 'Continue').click();
}

test('somebody new from a provider is asked for what is missing, and goes on', async ({
  page,
}, info) => {
  await page.goto(`${owing()}/login`);
  await ready(page, info);
  await withProvider(page);

  await expect(heading(page)).toHaveText(more);
  await expect(heading(page)).toBeFocused();
  await ready(page, info);
  // Only what is missing, and the way back.
  await expect(page.locator('.ae-field')).toHaveCount(2);
  await expect(button(page, 'Back to sign in')).toBeVisible();
  await axe(page, info);

  // Without a capital: the browser cannot judge that, and auth-engine does.
  await trait(page, 'first_name').fill('grace');
  await trait(page, 'birthdate').fill('1906-12-09');
  await button(page, 'Continue').click();
  await refused(trait(page, 'first_name'), 'This was not accepted. Check it and try again');
  await expect(trait(page, 'first_name')).toHaveValue('grace');
  await expect(trait(page, 'birthdate')).toHaveValue('1906-12-09');

  await answer(page, info);
  await expect(heading(page)).toHaveText('Your account');
});

test('and goes on to another application', async ({ page }, info) => {
  await page.goto(`${env('E2E_SIGN_OUT_OTHER_URL')}/enter?client=Archive&scope=openid+email`);
  await ready(page, info);
  await withProvider(page);

  await answer(page, info);
  await expect(heading(page)).toHaveText('Inside');
});

test('somebody who has a password is asked once', async ({ page, context }, info) => {
  await page.goto(`${owing()}/login`);
  await ready(page, info);
  await submit(page, known('owed', info));
  await answer(page, info);
  await expect(heading(page)).toHaveText('Your account');

  await context.clearCookies();
  await page.goto(`${owing()}/login`);
  await ready(page, info);
  await submit(page, known('owed', info));
  await expect(heading(page)).toHaveText('Your account');
});

test('where nothing is missing any more, there is only the button', async ({ page }, info) => {
  await page.goto(`${owing()}/login`);
  await ready(page, info);
  await submit(page, known('settled', info));
  await expect(heading(page)).toHaveText(more);
  // Their backend gives it meanwhile.
  const [, secretKey] = JSON.parse(env('E2E_PROVIDERS_TRAITS_KEYS')) as string[];
  const id = env(`E2E_OWING_settled_${info.project.name}`);
  const response = await fetch(`${env('E2E_PROVIDERS_API_URL')}/v1/admin/users/${id}`, {
    method: 'PATCH',
    headers: { 'X-Auth-Engine-Key': secretKey!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ traits: { first_name: 'Grace', birthdate: '1906-12-09' } }),
  });
  expect(response.ok).toBe(true);
  await page.reload();

  await expect(page.locator('.ae-field')).toHaveCount(0);
  await expect(alert(page)).not.toHaveText(cannotSignIn);
  await button(page, 'Continue').click();
  await expect(heading(page)).toHaveText('Your account');
});
