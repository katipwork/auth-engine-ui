// The page of the setting-flow, in which a signed-in person changes their own Traits. Against
// auth-engine 0.7.0 or newer, but for what an older one is told.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { randomBytes, randomInt } from 'node:crypto';
import {
  env,
  expectNoToken,
  listsSettings,
  message,
  needsSettings,
  record,
  targetSize,
} from '../support.js';
import { expectLogged, expectNotLogged, password, submit, test } from './support.js';

type Tenant = 'NAMES' | 'KINDS' | 'REQUIRED' | 'CHOICES' | 'HIDDEN' | 'NONE';
type Traits = Record<string, unknown>;

const originOf = (tenant: Tenant) => env(`E2E_SETTINGS_${tenant}_URL`);
const newEmail = () => `${randomBytes(6).toString('hex')}@example.com`;
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const save = (page: Page) => button(page, 'Save changes');
const notice = (page: Page) => page.locator('#flow-notice');
const alert = (page: Page) => page.locator('.ae-alert');
// By the name of the input: a label that is marked holds the mark too.
const trait = (page: Page, name: string) => page.locator(`[name="traits.${name}"]`);

async function admin(tenant: Tenant, method: string, path: string, body?: object) {
  const response = await fetch(`${env('E2E_TRAITS_API_URL')}/v1/admin${path}`, {
    method,
    headers: {
      'X-Auth-Engine-Key': env(`E2E_SETTINGS_${tenant}_KEY`),
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  return (await response.json()) as { id: string; traits: Traits };
}

/** A User of a test's own, made as the backend of the Tenant would. */
async function user(tenant: Tenant, traits: Traits = {}) {
  const email = newEmail();
  const { id } = await admin(tenant, 'POST', '/users', { email, password, traits });
  return { email, id };
}

/** Gives a User a verified phone number, as they would from an application of their own. */
async function addPhone(tenant: Tenant, email: string, phone: string) {
  const key = { 'X-Auth-Engine-Key': env(`E2E_SETTINGS_${tenant}_PUBLISHABLE_KEY`) };
  const call = async (path: string, body: object, token?: string) => {
    const response = await fetch(`${env('E2E_TRAITS_API_URL')}/v1${path}`, {
      method: 'POST',
      headers: {
        ...key,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    expect(response.ok, `POST ${path}: ${response.status}`).toBe(true);
    return (await response.json()) as Record<string, string>;
  };
  const signedIn = await call('/sessions', { method: 'password', email, password });
  const token = signedIn['session_token']!;
  const added = await call('/user/identifiers', { phone }, token);
  const { code } = await message(phone);
  await call(`/user/identifiers/${added['identifier_id']}/verification`, { code }, token);
}

/** Replaces the Traits Schema of a Tenant, as its backend would. */
async function setSchema(tenant: Tenant, schema: object, managed: string[]) {
  await admin(tenant, 'PUT', '/tenant/traits-schema', { schema, user_managed: managed });
}

const traitsOf = async (tenant: Tenant, id: string) =>
  (await admin(tenant, 'GET', `/users/${id}`)).traits;

/** Waits until the script has taken over the form. */
const ready = (page: Page) => expect(page.locator('form[novalidate]')).toBeVisible();

/** Signs in and goes to the page. */
async function open(page: Page, tenant: Tenant, email: string) {
  await page.goto(`${originOf(tenant)}/login`);
  await expect(page.locator('.ae-show')).toBeVisible();
  await submit(page, email);
  await expect(heading(page)).toHaveText('Your account');
  await page.getByRole('link', { name: 'Your details' }).click();
  await expect(page).toHaveURL(/\/settings\?flow=flw_/);
  await expect(heading(page)).toHaveText('Your details');
}

async function saved(page: Page) {
  await expect(notice(page)).toHaveText('Your changes are saved');
  // Said with the heading, which has the focus once the page has loaded.
  await expect(heading(page)).toBeFocused();
  await expect(heading(page)).toHaveAccessibleDescription(/Your changes are saved/);
  await ready(page);
}

/** Whether the field was refused: it has the focus, and what was said is read with it. */
async function refused(field: Locator, said: string) {
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(new RegExp(said));
}

function posts(page: Page) {
  const posted: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posted.push(request.url());
  });
  return posted;
}

/** In both themes. */
async function axe(page: Page) {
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

// The Tenant of the sign-up with these fields, which has no `browser_settings_url`. It runs
// against every auth-engine that the library supports.
test('where the page is not set up, it says so and the log says why', async ({ page }) => {
  const origin = env('E2E_TRAITS_NAMES_URL');
  const why = listsSettings()
    ? 'The Tenant has not set up the setting-flow'
    : 'auth-engine does not know the setting-flow';

  // Without a flow, and with one of an address that was kept.
  for (const path of ['/settings', '/settings?flow=flw_gone']) {
    await page.goto(`${origin}${path}`);
    await expect(alert(page)).toHaveText('Changing your details is not available');
    await expect(page).toHaveURL(`${origin}${path}`);
  }
  await expectLogged('traits-names', why);
});

test.describe('where auth-engine has the setting-flow', () => {
  test.skip(() => !listsSettings(), needsSettings);

  test('somebody who is not signed in comes to the page once they are', async ({ page }) => {
    const { email } = await user('NAMES', { first_name: 'Ada', last_name: 'Lovelace' });
    await page.goto(`${originOf('NAMES')}/settings`);
    await expect(page).toHaveURL(/\/login\?flow=flw_/);
    await expect(page.locator('.ae-show')).toBeVisible();
    await submit(page, email);

    await expect(page).toHaveURL(/\/settings\?flow=flw_/);
    await expect(trait(page, 'first_name')).toHaveValue('Ada');
  });

  test('a person changes a name and a date of birth, and they are there again', async ({
    page,
  }) => {
    const phone = `+668${randomInt(10_000_000, 100_000_000)}`;
    const names = { first_name: 'Ada', last_name: 'Lovelace', birthdate: '1990-12-10' };
    const { email, id } = await user('NAMES', names);
    await addPhone('NAMES', email, phone);
    const received = record(page);
    await open(page, 'NAMES', email);

    await expect(page.locator('.ae-account dt')).toHaveText(['Email', 'Phone number']);
    await expect(page.locator('.ae-account dd')).toHaveText([email, phone]);
    await expect(page.locator('input[name=email], input[name=phone]')).toHaveCount(0);
    await expect(trait(page, 'first_name')).toHaveValue('Ada');
    await expect(trait(page, 'birthdate')).toHaveValue('1990-12-10');
    await expect(notice(page)).toHaveCount(0);
    await ready(page);
    await axe(page);

    await trait(page, 'first_name').fill('Augusta');
    await trait(page, 'birthdate').fill('1815-12-10');
    await save(page).click();
    await saved(page);
    await axe(page);
    await expectNoToken(page, await received());

    // Loaded anew, by the way it was come to.
    await page.goto(`${originOf('NAMES')}/settings`);
    await expect(trait(page, 'first_name')).toHaveValue('Augusta');
    await expect(trait(page, 'birthdate')).toHaveValue('1815-12-10');
    expect(await traitsOf('NAMES', id)).toEqual({
      first_name: 'Augusta',
      last_name: 'Lovelace',
      birthdate: '1815-12-10',
    });
  });

  const stored = {
    nickname: 'Addie',
    member_code: 'a1',
    handle: 'ada',
    work_email: 'ada@work.example',
    website: 'https://ada.example',
    seen_at: '2026-01-31T14:30:00+07:00',
    born: '1990-12-10',
    age: 36,
    weight: 55.5,
    shirt_size: 'S',
    newsletter: true,
    has_pet: false,
    terms: true,
  };

  test('each kind of Trait is shown with its value, saved and kept as its type', async ({
    page,
  }) => {
    const { email, id } = await user('KINDS', stored);
    await open(page, 'KINDS', email);

    for (const [name, value] of Object.entries(stored)) {
      await expect(trait(page, name), name).toHaveValue(String(value));
    }
    // A choice and not a box, required or not, so that "no" is sent too.
    await expect(page.locator('input[type=checkbox]')).toHaveCount(0);
    await expect(trait(page, 'newsletter').locator('option')).toHaveText(['', 'Yes', 'No']);
    await ready(page);
    await axe(page);

    const changed = {
      nickname: 'Ada',
      member_code: 'b2',
      handle: 'countess',
      work_email: 'ada@home.example',
      website: 'https://home.example',
      seen_at: '2026-02-01T09:00:00+07:00',
      born: '1815-12-10',
      age: '37',
      weight: '56',
    };
    for (const [name, value] of Object.entries(changed)) await trait(page, name).fill(value);
    await trait(page, 'shirt_size').selectOption('L');
    await trait(page, 'newsletter').selectOption('false');
    await trait(page, 'has_pet').selectOption('true');
    await save(page).click();
    await saved(page);

    expect(await traitsOf('KINDS', id)).toEqual({
      ...changed,
      age: 37,
      weight: 56,
      shirt_size: 'L',
      newsletter: false,
      has_pet: true,
      terms: true,
    });
  });

  test('a field that is emptied is removed, and a required one cannot be', async ({ page }) => {
    const { email, id } = await user('KINDS', stored);
    const posted = posts(page);
    await open(page, 'KINDS', email);
    await ready(page);
    const before = posted.length;

    await trait(page, 'has_pet').selectOption('');
    await save(page).click();
    await refused(trait(page, 'has_pet'), 'Choose one from the list');
    expect(posted).toHaveLength(before);

    await trait(page, 'has_pet').selectOption('false');
    await trait(page, 'nickname').fill('');
    await trait(page, 'age').fill('');
    await trait(page, 'shirt_size').selectOption('');
    await trait(page, 'newsletter').selectOption('');
    await trait(page, 'born').press('Backspace');
    await expect(trait(page, 'born')).toHaveValue('');
    await save(page).click();
    await saved(page);

    const kept: Traits = { ...stored };
    for (const name of ['nickname', 'age', 'shirt_size', 'newsletter', 'born']) delete kept[name];
    expect(await traitsOf('KINDS', id)).toEqual(kept);
    // Left empty: no first value of the schema is filled in.
    for (const name of ['nickname', 'shirt_size', 'newsletter', 'born']) {
      await expect(trait(page, name)).toHaveValue('');
    }
  });

  test('several wrong values are each said before the form is sent', async ({ page }) => {
    const { email } = await user('KINDS', stored);
    const posted = posts(page);
    await open(page, 'KINDS', email);
    await ready(page);
    const before = posted.length;

    await trait(page, 'nickname').fill('Augusta');
    await trait(page, 'age').fill('2');
    await trait(page, 'work_email').fill('ada');
    await save(page).click();

    await refused(trait(page, 'nickname'), 'Use 2 to 5 characters');
    await expect(trait(page, 'work_email')).toHaveAttribute('aria-invalid', 'true');
    await expect(trait(page, 'age')).toHaveAccessibleDescription(
      'Enter a whole number from 13 to 120',
    );
    expect(posted).toHaveLength(before);
    await axe(page);
  });

  test('what only auth-engine refuses is said under its field, and the rest is kept', async ({
    page,
  }) => {
    const { email, id } = await user('KINDS', stored);
    await open(page, 'KINDS', email);
    await ready(page);

    // Its pattern is not anchored, so that no browser judges it.
    await trait(page, 'member_code').fill('none');
    await trait(page, 'handle').fill('countess');
    await trait(page, 'nickname').fill('');
    await save(page).click();

    await refused(trait(page, 'member_code'), 'This was not accepted. Check it and try again');
    await expect(alert(page)).toBeEmpty();
    await ready(page);
    await expect(trait(page, 'member_code')).toHaveValue('none');
    await expect(trait(page, 'handle')).toHaveValue('countess');
    await expect(trait(page, 'nickname')).toHaveValue('');
    expect(await traitsOf('KINDS', id)).toEqual(stored);
    await axe(page);

    await trait(page, 'member_code').fill('c3');
    await save(page).click();
    await saved(page);
    const kept: Traits = { ...stored, member_code: 'c3', handle: 'countess' };
    delete kept['nickname'];
    expect(await traitsOf('KINDS', id)).toEqual(kept);
  });

  test('what the Tenant changes meanwhile is kept, where the person did not', async ({ page }) => {
    const names = { first_name: 'Ada', last_name: 'Lovelace' };
    const { email, id } = await user('NAMES', names);
    await open(page, 'NAMES', email);
    await ready(page);
    await admin('NAMES', 'PATCH', `/users/${id}`, { traits: { last_name: 'King' } });

    await trait(page, 'first_name').fill('Augusta');
    await save(page).click();
    await saved(page);

    expect(await traitsOf('NAMES', id)).toEqual({ first_name: 'Augusta', last_name: 'King' });
    await expect(trait(page, 'last_name')).toHaveValue('King');
  });

  test('a form drawn for one person changes nothing once another is signed in', async ({
    page,
    context,
  }) => {
    const ada = { first_name: 'Ada', last_name: 'Lovelace' };
    const grace = { first_name: 'Grace', last_name: 'Hopper' };
    const first = await user('NAMES', ada);
    const second = await user('NAMES', grace);
    await open(page, 'NAMES', first.email);
    await ready(page);
    const address = page.url();

    // Another tab: signed out, and somebody else signed in.
    const other = await context.newPage();
    await other.goto(`${originOf('NAMES')}/account`);
    await button(other, 'Sign out').click();
    await expect(other.locator('.ae-show')).toBeVisible();
    await submit(other, second.email);
    await expect(heading(other)).toHaveText('Your account');

    await trait(page, 'first_name').fill('Augusta');
    await save(page).click();
    await expect(page).toHaveURL(/\/error\?error=flow_not_found/);
    await expect(alert(page)).toHaveText(
      'This page has expired. Open it again from where you came',
    );
    await expect(page.getByText('You are not signed in yet')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Go to this site' })).toBeVisible();
    expect(await traitsOf('NAMES', first.id)).toEqual(ada);
    expect(await traitsOf('NAMES', second.id)).toEqual(grace);

    // And the page itself, of the flow of the first.
    await page.goto(address);
    await expect(alert(page)).toHaveText('This page has expired. Start again');
    await expect(page.locator('.ae-account')).toHaveCount(0);
    await page.getByRole('link', { name: 'Start again' }).click();
    await expect(trait(page, 'first_name')).toHaveValue('Grace');
  });

  test('a value that is no longer a choice stays until another is picked', async ({ page }) => {
    const size = (values: string[]) =>
      setSchema(
        'CHOICES',
        { type: 'object', properties: { size: { type: 'string', enum: values } } },
        ['size'],
      );
    await size(['S', 'M']);
    const { email, id } = await user('CHOICES', { size: 'M' });
    await size(['S', 'L']);
    await open(page, 'CHOICES', email);
    await ready(page);

    await expect(trait(page, 'size')).toHaveValue('M');
    await expect(trait(page, 'size').locator('option')).toHaveText(['', 'S', 'L', 'M']);
    // auth-engine holds all of the Traits to the schema, so it has to be picked anew to save.
    await save(page).click();
    await refused(trait(page, 'size'), 'Choose one from the list');
    expect(await traitsOf('CHOICES', id)).toEqual({ size: 'M' });

    await ready(page);
    await trait(page, 'size').selectOption('L');
    await save(page).click();
    await saved(page);
    await expect(trait(page, 'size').locator('option')).toHaveText(['', 'S', 'L']);
    expect(await traitsOf('CHOICES', id)).toEqual({ size: 'L' });
  });

  test('a refusal that names no field is said above the form, and in the log', async ({ page }) => {
    const { email, id } = await user('HIDDEN', { first_name: 'Ada' });
    await open(page, 'HIDDEN', email);
    await ready(page);
    // Now required, and not for the person to give.
    await setSchema(
      'HIDDEN',
      {
        type: 'object',
        properties: { first_name: { type: 'string' }, plan: { type: 'string' } },
        required: ['plan'],
      },
      ['first_name'],
    );

    await trait(page, 'first_name').fill('Unrepeatable');
    await save(page).click();

    await expect(alert(page)).toHaveText('Your changes could not be saved');
    await expect(heading(page)).toBeFocused();
    await expect(heading(page)).toHaveAccessibleDescription(/could not be saved/);
    await expect(trait(page, 'first_name')).toHaveValue('Unrepeatable');
    await expectLogged('settings-hidden', 'A settings flow was answered with "invalid_traits"');
    await expectNotLogged('settings-hidden', 'Unrepeatable');
    expect(await traitsOf('HIDDEN', id)).toEqual({ first_name: 'Ada' });
  });

  test('where there is nothing to change, the page says so', async ({ page }) => {
    const { email } = await user('NONE');
    await open(page, 'NONE', email);

    await expect(notice(page)).toHaveText('There is nothing here that you can change');
    await expect(page.locator('.ae-account dd')).toHaveText([email]);
    await expect(page.locator('form')).toHaveCount(0);
    await axe(page);
  });

  test('a flow that is unknown says that the page has expired', async ({ page }) => {
    await page.goto(`${originOf('NAMES')}/settings?flow=flw_gone`);
    await expect(alert(page)).toHaveText('This page has expired. Start again');
    await expect(page.getByRole('link', { name: 'Start again' })).toHaveAttribute('href', '?');
  });

  test('a required text or date cannot be emptied', async ({ page }) => {
    const kept = { nickname: 'Addie', born: '1990-12-10' };
    const { email, id } = await user('REQUIRED', kept);
    const posted = posts(page);
    await open(page, 'REQUIRED', email);
    await ready(page);
    const before = posted.length;

    await expect(page.getByRole('button', { name: /^Clear/ })).toHaveCount(0);
    await trait(page, 'born').press('Backspace');
    await expect(trait(page, 'born')).toHaveValue('1990-12-10');
    await trait(page, 'nickname').fill('');
    await save(page).click();
    await refused(trait(page, 'nickname'), 'Fill in this field');
    expect(posted).toHaveLength(before);
    expect(await traitsOf('REQUIRED', id)).toEqual(kept);
  });

  test('the whole of it works with the keyboard', async ({ page }) => {
    const { email, id } = await user('KINDS', stored);
    await open(page, 'KINDS', email);
    await ready(page);
    // By Tab alone, from the heading down.
    const tabTo = async (target: Locator) => {
      for (let pressed = 0; pressed < 40; pressed += 1) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((element) => element === document.activeElement)) return;
      }
      await expect(target).toBeFocused();
    };

    await heading(page).focus();
    await tabTo(trait(page, 'nickname'));
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Ada');
    await tabTo(button(page, 'Clear Birthday'));
    await page.keyboard.press('Enter');
    await expect(trait(page, 'born')).toHaveValue('');
    await tabTo(trait(page, 'shirt_size'));
    await page.keyboard.press('L');
    await expect(trait(page, 'shirt_size')).toHaveValue('L');
    await tabTo(save(page));
    await page.keyboard.press('Enter');
    await saved(page);

    const kept: Traits = { ...stored, nickname: 'Ada', shirt_size: 'L' };
    delete kept['born'];
    expect(await traitsOf('KINDS', id)).toEqual(kept);
  });

  test('the page is in Thai', async ({ page }) => {
    const { email } = await user('NAMES', { first_name: 'Ada', last_name: 'Lovelace' });
    await open(page, 'NAMES', email);
    const tenant = env('E2E_SETTINGS_NAMES_TENANT');
    await page.goto(`${originOf('NAMES')}/v1/tenants/${tenant}/browser/settings?language=th`);

    await expect(page.locator('.ae-sign-in')).toHaveAttribute('lang', 'th');
    await expect(heading(page)).toHaveText('ข้อมูลของคุณ');
    await expect(page.locator('.ae-account dt')).toHaveText(['อีเมล']);
    await ready(page);
    await expect(page.getByRole('button', { name: /^ล้าง/ })).toBeVisible();
    await button(page, 'บันทึก').click();
    await expect(notice(page)).toHaveText('บันทึกการเปลี่ยนแปลงแล้ว');
    await axe(page);
  });
});
