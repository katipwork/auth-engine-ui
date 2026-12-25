import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import {
  api,
  enrolledUser,
  newPhoneUser,
  newUser,
  pendingToken,
  readQr,
  totp,
  wrongTotp,
  type Tenant,
} from './second-factor.js';
import {
  alert,
  env,
  expectNoToken,
  message,
  notAvailable,
  password,
  record,
  signIn,
  targetSize,
} from './support.js';

const ended = 'This sign-in has ended. Sign in again';
const refused = 'That code was not accepted. Wait for the next one in the app and try again';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const codeField = (page: Page) => page.getByLabel('6-digit code');
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm' });
const codes = (page: Page) => page.locator('.ae-codes li');
const secretShown = async (page: Page) => (await page.locator('.ae-secret').textContent())!;

const fontOf = (element: Locator) =>
  element.evaluate((found) => getComputedStyle(found).fontFamily);

const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze()).violations;

const inBothThemes = async (page: Page, check: () => Promise<void>) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['dark', 'light']) {
    await page.locator('html').evaluate((html, value) => {
      html.setAttribute('data-ae-theme', value);
    }, theme);
    await check();
  }
};

async function toSecondStep(page: Page, email: string, origin = 'E2E_SECOND_FACTOR_URL') {
  await signIn(page, email, password, env(origin));
}

/** Signs in a new User up to the QR code, and gives the secret. */
async function toEnrolment(page: Page, tenant: Tenant = 'SECOND', origin?: string) {
  const user = await newUser(tenant);
  await toSecondStep(page, user.email, origin);
  await expect(page.locator('.ae-qr')).toBeVisible();
  return { ...user, secret: await secretShown(page) };
}

/** The secret, the codes and the token are in memory only. */
async function expectNotKept(page: Page, ...values: string[]) {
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
  for (const value of [...values, 'psi_']) expect(kept).not.toContain(value);
}

test('the six digits of the app sign in, a wrong code first', async ({ page, context }) => {
  const user = await enrolledUser('SECOND');
  const received = record(page);
  await toSecondStep(page, user.email);

  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await expect(codeField(page)).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(codeField(page)).toHaveAttribute('inputmode', 'numeric');
  expect(await context.cookies()).toEqual([]);
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));

  await codeField(page).fill('123');
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription('Enter the 6 digits');

  await codeField(page).fill(wrongTotp(user.secret));
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(refused);
  await expect(codeField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(codeField(page)).toBeFocused();
  await expect(alert(page)).toHaveText('');
  await expect(page.getByRole('button', { name: 'Back to sign in' })).toBeVisible();
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));

  // What was said of the refused code goes once another is typed.
  await codeField(page).pressSequentially('1');
  await expect(codeField(page)).not.toHaveAttribute('aria-invalid', 'true');
  await expect(codeField(page)).toHaveAccessibleDescription('');

  // As it is pasted from an app that shows two groups.
  const code = totp(user.secret, 1);
  await codeField(page).fill(` ${code.slice(0, 3)} ${code.slice(3)} `);
  await expectNotKept(page, user.secret, code);
  await confirm(page).click();

  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
  await expect(page.getByText(`Signed in as ${user.id}`)).toBeVisible();
  await expectNoToken(page, await received());
});

test('a Recovery Code signs in, typed small and without its hyphen', async ({ page }) => {
  const user = await enrolledUser('SECOND');
  await toSecondStep(page, user.email);

  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await expect(heading(page, 'Use a recovery code')).toBeFocused();
  const field = page.getByLabel('Recovery code', { exact: true });
  await expect(field).toHaveAttribute('autocomplete', 'off');
  await expect(field).toHaveAttribute('inputmode', 'text');
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));

  await field.fill('AAAAA-AAAAA');
  await confirm(page).click();
  await expect(field).toHaveAccessibleDescription(
    'That recovery code was not accepted. Each works once',
  );

  await field.fill(user.recoveryCodes[0]!.replace('-', '').toLowerCase());
  await confirm(page).click();
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
});

test('the person can go back to the first step', async ({ page }) => {
  const user = await enrolledUser('SECOND');
  await toSecondStep(page, user.email);
  await page.getByRole('button', { name: 'Back to sign in' }).click();

  await expect(heading(page, 'Sign in')).toBeFocused();
  await expect(alert(page)).toHaveText('');
  await expect(page.getByLabel('Email')).toBeVisible();
});

// The first message to an enrolled User tells of the Second Factor; the code comes second.
test('a code by email goes on to the Second Factor, and leaving shows the first screen', async ({
  page,
}) => {
  const user = await enrolledUser('SECOND');
  await page.goto(`${env('E2E_SECOND_FACTOR_URL')}/login`);
  await page.getByRole('button', { name: 'Get a code by email instead' }).click();
  await page.getByLabel('Email').fill(user.email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await codeField(page).fill((await message(user.email, 'en', 2)).code!);
  await confirm(page).click();

  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await expect(codeField(page)).toHaveValue('');
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  // The password form, and no screen of the code that was used.
  await expect(heading(page, 'Sign in')).toBeFocused();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();

  await signIn(page, user.email, password, env('E2E_SECOND_FACTOR_URL'));
  await codeField(page).fill(totp(user.secret, 1));
  await confirm(page).click();
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
});

test('the link of a message goes on to the Second Factor, and is not shown again', async ({
  page,
}) => {
  const user = await enrolledUser('SECOND');
  const at = env('E2E_SECOND_FACTOR_URL');
  await api('SECOND', '/sign-in-codes', { email: user.email });
  await page.goto((await message(user.email, 'en', 2)).link!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(heading(page, 'Sign in')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Get a code by email instead' })).toBeVisible();

  // The same, and finished with the code of the app.
  const other = await enrolledUser('SECOND');
  await api('SECOND', '/sign-in-codes', { email: other.email });
  await page.goto((await message(other.email, 'en', 2)).link!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await codeField(page).fill(totp(other.secret, 1));
  await confirm(page).click();
  await expect(page).toHaveURL(`${at}/account`);
});

test('leaving the second step on a Tenant of numbers only shows the phone screen', async ({
  page,
}) => {
  const { phone } = await newPhoneUser('SECOND_PHONE');
  await page.clock.install();
  await page.goto(`${env('E2E_SECOND_PHONE_URL')}/login`);
  await page.getByLabel('Phone number').fill(phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await codeField(page).fill((await message(phone)).code!);
  await confirm(page).click();

  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(heading(page, 'Sign in with your phone')).toBeFocused();
  await expect(alert(page)).toHaveText('');
  await expect(page.getByLabel('Email')).toHaveCount(0);

  // Ten minutes later at the second step: the explanation is read with the field.
  const other = await newPhoneUser('SECOND_PHONE');
  await page.getByLabel('Phone number').fill(other.phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await codeField(page).fill((await message(other.phone)).code!);
  await confirm(page).click();
  await expect(page.locator('.ae-qr')).toBeVisible();
  await page.clock.fastForward('10:00');
  await codeField(page).fill('123456');
  await confirm(page).click();

  await expect(alert(page)).toHaveText(ended);
  await expect(page.getByLabel('Phone number')).toBeFocused();
  await expect(page.getByLabel('Phone number')).toHaveAccessibleDescription(
    `${ended} Start with + and the country code, such as +66812345678`,
  );
});

test('five refused codes end it, and the first step explains', async ({ page }) => {
  const user = await enrolledUser('SECOND');
  await toSecondStep(page, user.email);

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await codeField(page).fill(wrongTotp(user.secret));
    const answered = page.waitForResponse('**/auth-engine/v1/sessions');
    await confirm(page).click();
    await answered;
    if (attempt < 5) await expect(codeField(page)).toHaveAccessibleDescription(refused);
  }

  await expect(alert(page)).toHaveText(ended);
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription(ended);
});

test('ten minutes later it has ended, and the code is not sent', async ({ page }) => {
  const user = await enrolledUser('SECOND');
  await page.clock.install();
  await toSecondStep(page, user.email);
  await codeField(page).fill(totp(user.secret, 1));
  const sent: string[] = [];
  page.on('request', (request) => sent.push(request.url()));

  await page.clock.fastForward('10:00');
  await confirm(page).click();

  await expect(alert(page)).toHaveText(ended);
  expect(sent).toEqual([]);
});

test('a clock that is hours wrong sends nobody back', async ({ page }) => {
  const user = await enrolledUser('SECOND');
  await page.clock.install({ time: new Date(Date.now() + 5 * 3600_000) });
  await toSecondStep(page, user.email);

  await codeField(page).fill(totp(user.secret, 1));
  await confirm(page).click();

  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
});

test('a wait is told, and the screen stays', async ({ page }) => {
  const user = await enrolledUser('SECOND_LIMITED');
  const other = await pendingToken('SECOND_LIMITED', user.email);
  await toSecondStep(page, user.email, 'E2E_SECOND_LIMITED_URL');
  await expect(codeField(page)).toBeVisible();
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await api('SECOND_LIMITED', '/sessions', {
      pending_sign_in_token: other,
      totp_code: wrongTotp(user.secret),
    });
  }

  await codeField(page).fill(wrongTotp(user.secret));
  const sixth = page.waitForResponse('**/auth-engine/v1/sessions');
  await confirm(page).click();
  await sixth;
  const answered = page.waitForResponse('**/auth-engine/v1/sessions');
  await codeField(page).fill(totp(user.secret, 1));
  await confirm(page).click();

  // A right code is refused too while it lasts.
  expect((await answered).status()).toBe(429);
  await expect(alert(page)).toHaveText(
    /^Too many tries\. You can try again in \d+ (second|minute)s?$/,
  );
  await expect(heading(page, 'Confirm it is you')).toBeVisible();
});

test('an Enrolment from beginning to end, and a sign-in with it afterwards', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const user = await newUser('SECOND');
  const received = record(page);
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('.js')) scripts.push(response.text());
  });
  // What only the package that draws QR codes holds.
  const qrPackage = async () => (await Promise.all(scripts)).join('').includes('bad rs block');

  await page.goto(`${env('E2E_SECOND_FACTOR_URL')}/login`);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.waitForLoadState('networkidle');
  expect(await qrPackage()).toBe(false);
  const started = page.waitForResponse('**/auth-engine/v1/user/second-factor');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const enrolment = (await (await started).json()) as { otpauth_url: string; secret: string };

  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  await expect(
    page.getByText(
      'We ask every account for a second step. Use an app such as Google Authenticator or 1Password',
    ),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  expect(await qrPackage()).toBe(true);
  expect(await secretShown(page)).toBe(enrolment.secret);
  // One press selects the whole key, and what is copied has no space in it.
  await page.locator('.ae-secret').click();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe(enrolment.secret);
  await inBothThemes(page, async () => {
    expect(await readQr(page)).toBe(enrolment.otpauth_url);
    expect(await violations(page)).toEqual([]);
  });
  await expectNotKept(page, enrolment.secret);

  await codeField(page).fill(wrongTotp(enrolment.secret));
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(
    'That code is not right. Wait for the next one in the app and try again',
  );
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));
  await expect(page.locator('.ae-qr')).toBeVisible();

  const confirmed = page.waitForResponse('**/auth-engine/v1/user/second-factor/confirmation');
  await codeField(page).fill(totp(enrolment.secret));
  await confirm(page).click();
  const given = (await (await confirmed).json()) as { recovery_codes: string[] };

  await expect(heading(page, 'Keep your recovery codes')).toBeFocused();
  await expect(codes(page)).toHaveText(given.recovery_codes);
  await expect(page.locator('.ae-qr, .ae-secret')).toHaveCount(0);
  await expectNotKept(page, enrolment.secret, ...given.recovery_codes);
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));
  // Still on the page, although the cookie of the Session is there.
  expect(await context.cookies()).toHaveLength(1);

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied');
  const text = `${given.recovery_codes.join('\n')}\n`;
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);

  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('recovery-codes.txt');
  expect(await readFile(await file.path(), 'utf8')).toBe(text);
  expect(requests.filter((url) => !url.startsWith('blob:'))).toEqual([]);

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('No.'));
  });
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Copying did not work here. Select the codes and copy them, or download them',
  );

  // Closing or reloading is warned of, and the person stays.
  const warning = page.waitForEvent('dialog');
  void page.evaluate(() => setTimeout(() => location.reload()));
  const dialog = await warning;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();

  const box = page.getByRole('checkbox', { name: 'I have saved these codes' });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(box).toBeFocused();
  await expect(box).toHaveAccessibleDescription('Save the codes, then tick the box');
  await box.check();
  const dialogs: string[] = [];
  page.on('dialog', (shown) => {
    dialogs.push(shown.type());
    void shown.accept();
  });
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
  expect(dialogs).toEqual([]);
  await expectNoToken(page, await received());

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/login`);
  await toSecondStep(page, user.email);
  await codeField(page).fill(totp(enrolment.secret, 1));
  await confirm(page).click();
  await expect(page.getByText(`Signed in as ${user.id}`)).toBeVisible();
});

test('the Thai lead names the application, and a long Tenant name is still read', async ({
  page,
}) => {
  const user = await newUser('SECOND_THAI');
  const origin = env('E2E_SECOND_THAI_URL');
  await page.goto(`${origin}/login`);
  await page.getByLabel('อีเมล').fill(user.email);
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
  const started = page.waitForResponse('**/auth-engine/v1/user/second-factor');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  const { otpauth_url: address } = (await (await started).json()) as { otpauth_url: string };

  await expect(page.getByText('Tea <b>House</b> & Co ขอให้ทุกบัญชีมีขั้นที่สอง')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 700 });
  await inBothThemes(page, async () => {
    expect(await readQr(page)).toBe(address);
    expect(await violations(page)).toEqual([]);
  });
});

test('every screen of the second step fits 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const fits = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

  const { secret } = await toEnrolment(page);
  await fits();
  await codeField(page).fill(totp(secret));
  // All six digits are seen, large as they are.
  const whole = async (field: Locator) =>
    expect(await field.evaluate((input) => input.scrollWidth - input.clientWidth)).toBe(0);
  await whole(codeField(page));
  await confirm(page).click();
  await expect(codes(page)).toHaveCount(10);
  const recoveryCode = (await codes(page).first().textContent())!;
  await fits();
  // Two columns, and no code broken over two lines.
  const [first, second, third] = await codes(page).all();
  const [a, b, c] = [
    (await first!.boundingBox())!,
    (await second!.boundingBox())!,
    (await third!.boundingBox())!,
  ];
  expect([b.y, c.x]).toEqual([a.y, a.x]);
  expect(c.height).toBeLessThan(40);

  const user = await enrolledUser('SECOND');
  await page.context().clearCookies();
  page.on('dialog', (dialog) => void dialog.accept());
  await toSecondStep(page, user.email);
  await expect(codeField(page)).toBeVisible();
  await fits();
  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  const field = page.getByLabel('Recovery code');
  await field.fill(recoveryCode);
  await whole(field);
  await fits();
});

test('the second step follows the layout "card" too', async ({ page }) => {
  const user = await newUser('SECOND');
  await page.goto(`${env('E2E_SECOND_FACTOR_URL')}/card`);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.locator('.ae-qr')).toBeVisible();
  await expect(page.locator('.ae-page')).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS('margin-top', '8px');
});

test('the key can be copied, for a phone that cannot scan its own screen', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { secret } = await toEnrolment(page);
  const copy = page.getByRole('button', { name: 'Copy key' });
  const told = page.locator('.ae-enrolment [role="status"]');
  expect(await fontOf(page.locator('.ae-secret'))).toContain('monospace');

  await copy.click();
  await expect(told).toHaveText('Copied');
  // In one piece, although it is read in groups.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(secret);
  expect(secret).toMatch(/^[A-Z2-7]+$/);
  await inBothThemes(page, async () => expect(await violations(page)).toEqual([]));

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('No.'));
  });
  await copy.click();
  await expect(told).toHaveText('Copying did not work here. Select the key and copy it');
  await expectNotKept(page, secret);
});

test('the whole way works with the keyboard alone', async ({ page }) => {
  const user = await newUser('SECOND');
  await page.goto(`${env('E2E_SECOND_FACTOR_URL')}/login`);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  const type = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  const password_ = async () => {
    await type('Tab');
    await page.keyboard.type(user.email);
    // Past "Forgot password?".
    await type('Tab', 'Tab');
    await page.keyboard.type(password);
    await type('Enter');
  };

  await password_();
  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  await expect(page.locator('.ae-qr')).toBeVisible();
  const secret = await secretShown(page);
  await type('Tab');
  await expect(page.getByRole('button', { name: 'Copy key' })).toBeFocused();
  await type('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type(totp(secret));
  await type('Enter');

  await expect(heading(page, 'Keep your recovery codes')).toBeFocused();
  await type('Tab');
  await expect(page.getByRole('button', { name: 'Copy' })).toBeFocused();
  await type('Tab', 'Tab');
  await expect(page.getByRole('checkbox')).toBeFocused();
  await type('Space', 'Tab', 'Enter');
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);

  await type('Tab', 'Enter');
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/login`);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await password_();
  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await type('Tab', 'Tab', 'Tab');
  await expect(page.getByRole('button', { name: 'Use a recovery code instead' })).toBeFocused();
  await type('Enter');
  await expect(heading(page, 'Use a recovery code')).toBeFocused();
  await type('Tab', 'Tab', 'Tab', 'Tab');
  await expect(page.getByRole('button', { name: 'Back to sign in' })).toBeFocused();
  await type('Shift+Tab', 'Enter');
  await expect(heading(page, 'Confirm it is you')).toBeFocused();
  await type('Tab');
  await page.keyboard.type(totp(secret, 1));
  await type('Enter');
  await expect(page).toHaveURL(`${env('E2E_SECOND_FACTOR_URL')}/account`);
});

test('an Enrolment that somebody else finished has ended, and the first step explains', async ({
  page,
}) => {
  const user = await newUser('SECOND');
  const started = page.waitForRequest('**/auth-engine/v1/user/second-factor');
  await toSecondStep(page, user.email);
  const token = (await started).postDataJSON() as { pending_sign_in_token: string };
  await expect(page.locator('.ae-qr')).toBeVisible();
  const shown = await secretShown(page);

  // Started again elsewhere: the secret on this page is of no more use.
  const again = await api('SECOND', '/user/second-factor', token);
  await codeField(page).fill(totp(shown));
  await confirm(page).click();
  await expect(codeField(page)).toHaveAccessibleDescription(/^That code is not right/);

  await api('SECOND', '/user/second-factor/confirmation', {
    ...token,
    totp_code: totp(again.body['secret']!),
  });
  await codeField(page).fill(totp(shown));
  await confirm(page).click();
  await expect(alert(page)).toHaveText(ended);
  await expect(page.getByLabel('Email')).toBeFocused();
});

test('where the QR code cannot be drawn, the words do not point at one', async ({ page }) => {
  await page.addInitScript(() => {
    CanvasRenderingContext2D.prototype.createImageData = () => {
      throw new Error('No.');
    };
  });
  const user = await newUser('SECOND');
  await toSecondStep(page, user.email);

  await expect(page.getByText('Type this key in the app')).toBeVisible();
  await expect(page.locator('.ae-qr')).toHaveCount(0);
  await codeField(page).fill(totp(await secretShown(page)));
  await confirm(page).click();
  await expect(codes(page)).toHaveCount(10);
});

test('an Enrolment that ran out offers a new QR code', async ({ page }) => {
  const { secret } = await toEnrolment(page);
  // It takes ten minutes to run out, so auth-engine is answered for once.
  await page.route(
    '**/auth-engine/v1/user/second-factor/confirmation',
    (route) => route.fulfill({ status: 409, json: { error: { code: 'no_enrolment' } } }),
    { times: 1 },
  );
  await codeField(page).fill(totp(secret));
  await confirm(page).click();

  await expect(alert(page)).toHaveText(
    'This QR code has run out. Get a new one and scan it in the app',
  );
  await expect(page.locator('.ae-qr, .ae-secret')).toHaveCount(0);
  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  await page.getByRole('button', { name: 'Show a new QR code' }).click();

  await expect(page.locator('.ae-qr')).toBeVisible();
  await expect(heading(page, 'Add an authenticator app')).toBeFocused();
  const next = await secretShown(page);
  expect(next).not.toBe(secret);
  await codeField(page).fill(totp(next));
  await confirm(page).click();
  await expect(codes(page)).toHaveCount(10);
});

test('the Session of somebody else in the browser is in nobody’s way', async ({ page }) => {
  // A cookie is of a host, whatever the port: this one is sent to the other application too.
  await signIn(page, 'ada@example.com');
  await expect(page).toHaveURL('/account');

  const { secret, id } = await toEnrolment(page);
  await codeField(page).fill(totp(secret));
  await confirm(page).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByText(`Signed in as ${id}`)).toBeVisible();
});

for (const [setup, origin, tenant] of [
  ['with cookie mode off', 'E2E_SECOND_COOKIE_OFF_URL', 'SECOND_COOKIE_OFF'],
  ['with the proxy not trusted', 'E2E_SECOND_UNTRUSTED_URL', 'SECOND'],
] as const) {
  test(`an Enrolment ${setup} signs nobody in and no token reaches the page`, async ({
    page,
    context,
  }) => {
    const received = record(page);
    const { secret, id } = await toEnrolment(page, tenant, origin);
    await codeField(page).fill(totp(secret));
    await confirm(page).click();

    await expect(alert(page)).toHaveText(notAvailable);
    await expectNoToken(page, await received());
    expect(await context.cookies()).toEqual([]);
    const [, secretKey] = JSON.parse(env(`E2E_${tenant}_KEYS`)) as string[];
    const sessions = await sessionsOf(env('E2E_AUTH_ENGINE_URL'), secretKey!, id);
    expect(sessions.count).toBe(0);
  });
}
