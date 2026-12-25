// Signing in with a code, by email and by SMS, against a released auth-engine.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import { alert, env, expectNoToken, message, record, signIn } from './support.js';

const origin = () => env('E2E_CODE_URL');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const codeField = (page: Page) => page.getByLabel('6-digit code');
const send = (page: Page) => page.getByRole('button', { name: 'Send code' });
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm' });
const wrongCode =
  'That code does not work. Check the latest one you received, or ask for a new one';
const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).include('.ae-root').analyze()).violations;

async function askByEmail(page: Page, email: string) {
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();
  await page.getByLabel('Email').fill(email);
  await send(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
}

async function askBySms(page: Page, typed: string) {
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await page.getByLabel('Phone number').fill(typed);
  await send(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
}

const otherCode = (code: string) => (code === '000000' ? '111111' : '000000');

test('a person asks for a code by email, asks again after a minute, and signs in', async ({
  page,
}) => {
  await page.clock.install();
  const received = record(page);
  await page.goto(`${origin()}/login`);
  await page.getByLabel('Email').fill('code@example.com');
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();

  // The address typed is kept, and the new screen has the focus on its heading.
  await expect(page.getByLabel('Email')).toHaveValue('code@example.com');
  await expect(heading(page, 'Get a code by email')).toBeFocused();
  await send(page).click();

  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(
    page.getByText('If an account uses this address, we sent a code to code@example.com'),
  ).toBeVisible();
  await expect(codeField(page)).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(codeField(page)).toHaveAttribute('inputmode', 'numeric');
  const first = await message('code@example.com');
  expect(first.language).toBe('en');

  await expect(page.getByText(/^You can send again in (60|59) seconds$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send again' })).toHaveCount(0);
  await page.clock.fastForward(61_000);
  const asked = page.waitForResponse((response) => response.url().endsWith('/sign-in-codes'));
  await page.getByRole('button', { name: 'Send again' }).click();
  expect((await asked).status()).toBe(202);
  await expect(page.getByText(/^You can send again in (60|59) seconds$/)).toBeVisible();
  await expect(codeField(page)).toBeFocused();

  // auth-engine has not seen a minute go by, so nothing was sent and the code in hand works.
  // Six digits send nothing by themselves.
  let sessions = 0;
  page.on('request', (request) => (sessions += request.url().endsWith('/sessions') ? 1 : 0));
  await codeField(page).fill(`${first.code!.slice(0, 3)} ${first.code!.slice(3)}`);
  expect(sessions).toBe(0);
  await confirm(page).click();

  await expect(page).toHaveURL(`${origin()}/account`);
  await expectNoToken(page, await received());
});

test('a number typed as it is written in the default country gets a code by SMS', async ({
  page,
}) => {
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await expect(heading(page, 'Sign in with your phone')).toBeFocused();
  await expect(page.getByLabel('Phone number')).toHaveAccessibleDescription(
    'For a number in another country, start with + and the country code',
  );

  await page.getByLabel('Phone number').fill('081 234');
  await send(page).click();
  await expect(page.getByLabel('Phone number')).toHaveAccessibleDescription(
    /That number is not right\. Check it and try again$/,
  );
  await expect(page.getByLabel('Phone number')).toBeFocused();

  await page.getByLabel('Phone number').fill('081 234 0001');
  await send(page).click();

  await expect(
    page.getByText('If an account uses this number, we sent a code to +66812340001'),
  ).toBeVisible();
  await codeField(page).fill((await message('+66812340001')).code!);
  await confirm(page).click();
  await expect(page).toHaveURL(`${origin()}/account`);
});

/** Whether any script that the page has loaded so far holds the numbering data. */
function numberingLoaded(page: Page) {
  const scripts: Promise<boolean>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() !== 'script') return;
    // A key of the data of libphonenumber-js.
    scripts.push(response.text().then((text) => text.includes('country_calling_codes')));
  });
  return async () => {
    await page.waitForLoadState('networkidle');
    return (await Promise.all(scripts)).includes(true);
  };
}

test('the numbering data is loaded only when the phone screen is opened, with a country', async ({
  page,
}) => {
  const loaded = numberingLoaded(page);
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();
  await expect(heading(page, 'Get a code by email')).toBeVisible();
  expect(await loaded()).toBe(false);

  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await expect.poll(loaded).toBe(true);
});

test('without a default country the phone screen loads no numbering data', async ({ page }) => {
  const loaded = numberingLoaded(page);
  await page.goto(`${env('E2E_PHONE_URL')}/login`);
  await page.getByLabel('Phone number').fill('+66812349999');
  await send(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();

  expect(await loaded()).toBe(false);
});

test('a number that starts with + needs no default country', async ({ page }) => {
  await askBySms(page, '+1 (213) 373-4253');

  await codeField(page).fill((await message('+12133734253')).code!);
  await confirm(page).click();

  await expect(page).toHaveURL(`${origin()}/account`);
});

test('a number that the Tenant sends nothing to is told under the field', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await page.getByLabel('Phone number').fill('+442079460958');
  await send(page).click();

  await expect(page.getByLabel('Phone number')).toHaveAccessibleDescription(
    /We cannot send a code to this number$/,
  );
  await expect(page.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');
  await expect(heading(page, 'Sign in with your phone')).toBeVisible();
});

test('a Tenant that takes phone numbers only shows the phone screen at once', async ({ page }) => {
  await page.goto(`${env('E2E_PHONE_URL')}/login`);

  await expect(heading(page, 'Sign in with your phone')).toBeVisible();
  await expect(page.getByLabel('Phone number')).toHaveAccessibleDescription(
    'Start with + and the country code, such as +66812345678',
  );
  await expect(page.getByLabel('Email')).toHaveCount(0);
  await expect(page.locator('.ae-link')).toHaveCount(0);

  // Without a default country nothing is guessed.
  await page.getByLabel('Phone number').fill('081 234 0004');
  await send(page).click();
  await expect(page.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Phone number').fill('+66 81 234 0004');
  await send(page).click();
  await codeField(page).fill((await message('+66812340004')).code!);
  await confirm(page).click();
  await expect(page).toHaveURL(`${env('E2E_PHONE_URL')}/account`);
});

test('a Tenant with codes off offers none', async ({ page }) => {
  await page.goto('/login');

  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await expect(page.locator('.ae-link')).toHaveCount(0);
});

test('a wrong code is told under the field, and the right one still works', async ({ page }) => {
  await askByEmail(page, 'wrong@example.com');
  const { code } = await message('wrong@example.com');

  await codeField(page).fill('123');
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription('Enter the 6 digits of the code');

  await codeField(page).fill(otherCode(code!));
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
  await expect(codeField(page)).toHaveAttribute('aria-invalid', 'true');
  // The line under the heading is read with it.
  await expect(heading(page, 'Enter the 6-digit code')).toHaveAccessibleDescription(
    'If an account uses this address, we sent a code to wrong@example.com',
  );
  await expect(codeField(page)).toBeFocused();

  // It is selected, so that the next one takes its place.
  await page.keyboard.type(code!);
  await expect(codeField(page)).not.toHaveAttribute('aria-invalid');
  await confirm(page).click();
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('after too many wrong codes, a wait is told', async ({ page }) => {
  await askByEmail(page, 'wait@example.com');
  const { code } = await message('wait@example.com');

  // Five failures for an address are free.
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await codeField(page).fill(otherCode(code!));
    const answered = page.waitForResponse((response) => response.url().endsWith('/sessions'));
    await confirm(page).click();
    await answered;
  }
  await codeField(page).fill(code!);
  await confirm(page).click();

  await expect(alert(page)).toHaveText(
    /^Too many tries\. You can try again in \d+ (second|minute)s?$/,
  );
});

test('a person can go back to the password, and to another address', async ({ page }) => {
  await askByEmail(page, 'other@example.com');

  await page.getByRole('button', { name: 'Use another email' }).click();
  await expect(heading(page, 'Get a code by email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveValue('other@example.com');
  await page.getByRole('button', { name: 'Use a password instead' }).click();

  await expect(heading(page, 'Sign in')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveValue('other@example.com');
  await signIn(page, 'other@example.com', undefined, origin());
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('a code that ends in a Pending Sign-in goes the way a password does', async ({ page }) => {
  const at = env('E2E_SECOND_FACTOR_URL');
  await page.goto(`${at}/login`);
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();
  await page.getByLabel('Email').fill('ada@example.com');
  await send(page).click();
  await codeField(page).fill((await message('ada@example.com')).code!);
  await confirm(page).click();

  await expect(page.getByRole('status')).toHaveText(
    'This account needs a step that is not supported here yet',
  );
});

test.describe('in Thai', () => {
  const at = () => `${env('E2E_THAI_URL')}/login`;

  test('the message is in the language of the page, and so is what is said of a code', async ({
    page,
  }) => {
    await page.goto(at());
    await page.getByRole('button', { name: 'รับรหัสทางอีเมลแทน' }).click();
    await page.getByLabel('อีเมล').fill('message@example.com');
    await page.getByRole('button', { name: 'ส่งรหัส' }).click();
    const sent = await message('message@example.com', 'th');

    await page.getByLabel('รหัส 6 หลัก').fill(otherCode(sent.code!));
    await page.getByRole('button', { name: 'ยืนยัน' }).click();

    await expect(page.getByLabel('รหัส 6 หลัก')).toHaveAccessibleDescription(
      'รหัสนี้ใช้ไม่ได้ ลองดูรหัสล่าสุดที่ได้รับ หรือขอรหัสใหม่',
    );
    expect(await violations(page)).toEqual([]);
  });

  test('when no SMS can be sent, no number of seconds is made up', async ({ page }) => {
    await page.goto(at());
    await page.getByRole('button', { name: 'ใช้เบอร์โทรศัพท์แทน' }).click();
    await page.getByLabel('เบอร์โทรศัพท์').fill('+66812340009');
    await page.getByRole('button', { name: 'ส่งรหัส' }).click();

    await expect(alert(page)).toHaveText('ขณะนี้ส่ง SMS ไม่ได้ ลองใหม่ภายหลัง');
  });
});

for (const theme of ['light', 'dark']) {
  test(`the screens of a code pass the accessibility check in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const themed = () =>
      page.locator('html').evaluate((html, value) => {
        html.setAttribute('data-ae-theme', value);
      }, theme);
    await page.goto(`${origin()}/login`);
    await themed();
    expect(await violations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Use a phone number instead' }).click();
    await send(page).click();
    await expect(page.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');
    expect(await violations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Use email instead' }).click();
    await page.getByRole('button', { name: 'Get a code by email instead' }).click();
    expect(await violations(page)).toEqual([]);
    await page.getByLabel('Email').fill(`${theme}@example.com`);
    await send(page).click();
    const { code } = await message(`${theme}@example.com`);
    await codeField(page).fill(otherCode(code!));
    await confirm(page).click();
    await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
    expect(await violations(page)).toEqual([]);
  });
}

test('the whole way by code works with the keyboard alone', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  const offered = page.getByRole('button', { name: 'Get a code by email instead' });
  await expect(offered).toBeEnabled();
  const tabTo = async (target: ReturnType<Page['locator']>) => {
    for (let press = 0; press < 8; press += 1) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((element) => element === document.activeElement)) return;
    }
    await expect(target).toBeFocused();
  };

  await tabTo(offered);
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Get a code by email')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type('keyboard@example.com');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type((await message('keyboard@example.com')).code!);
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(`${origin()}/account`);
  const users = JSON.parse(env('E2E_CODE_USERS')) as Record<string, string>;
  const sessions = await sessionsOf(
    env('E2E_AUTH_ENGINE_URL'),
    env('E2E_CODE_SECRET_KEY'),
    users['keyboard']!,
  );
  expect(sessions.count).toBe(1);
});

test('the screens of a code fit in 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const fits = async () => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  };
  await page.goto(`${origin()}/login`);
  await page.getByRole('button', { name: 'Use a phone number instead' }).click();
  await fits();
  await page.getByRole('button', { name: 'Use email instead' }).click();
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();
  await fits();
  // No account: the screen is the same, and the long address wraps.
  await page.getByLabel('Email').fill(`${'long'.repeat(12)}@example.com`);
  await send(page).click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
  await fits();
});
