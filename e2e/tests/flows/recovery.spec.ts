// A Recovery in a Browser Flow: a Recovery Code at the second step, the choice of what becomes of
// the authenticator app, and what follows each way. The tests change the configuration of their
// two Tenants, so they stay in this file, which runs one test at a time, and set it back.
import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { setTraits } from '../../stack/flow-traits.js';
import {
  api,
  enrolledUser,
  newPhone,
  pendingToken,
  totp,
  wrongTotp,
  type Tenant,
} from '../second-factor.js';
import { alert, env, message } from '../support.js';
import {
  axe,
  button,
  codeField,
  codesOf,
  confirm,
  cookieNames,
  expectNotStored,
  heading,
  logOf,
  originOf,
  ready,
  screen,
  secretOf,
  sessionCookie,
  signedIn,
  signInTo,
} from './second-step-support.js';
import { password, submit, test } from './support.js';

const tenant = 'FLOW_RECOVERY';
const wholeCode = /^[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/;
const lost = 'Lost your authenticator app? Use a recovery code';
const accepted = 'Your recovery code was accepted';
const replace = 'Set up a new authenticator app';
const keep = 'Keep the app I have';
const remove = 'Stop using an authenticator app';
const instead = 'Keep the app I have instead';

/** The button of a way of the choice, by its name without the line under it. */
const way = (page: Page, name: string) =>
  page.locator('.ae-choices button').filter({ has: page.getByText(name, { exact: true }) });

type User = Awaited<ReturnType<typeof enrolledUser>>;

const keysOf = (of: Tenant) => JSON.parse(env(`E2E_${of}_KEYS`)) as [string, string];

async function admin(of: Tenant, method: string, path: string, body?: object) {
  const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin${path}`, {
    method,
    headers: { 'X-Auth-Engine-Key': keysOf(of)[1], 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
}

const configure = (change: object, of: Tenant = tenant) =>
  admin(of, 'PATCH', '/tenant/configuration', change);

const asBefore = {
  second_factor_policy: 'required',
  required_identifier_kinds: [],
  required_traits_at_sign_in: 'disabled',
  default_language: 'en',
};

test.afterEach(async () => {
  await configure(asBefore);
  await configure({ second_factor_policy: 'required' }, 'CONSENT_RECOVERY');
});

const recoveryField = (page: Page) => page.getByLabel('Recovery code');

/** From the screen of the app to that of a Recovery Code. */
async function toRecoveryCode(page: Page) {
  await screen(page, 'Confirm it is you');
  await page.getByRole('link', { name: lost, exact: true }).click();
  await screen(page, 'Use a recovery code');
}

/** From the password to the choice, by a Recovery Code of the User. */
async function toChoice(
  page: Page,
  user: User,
  code = user.recoveryCodes[0]!,
  of: Tenant = tenant,
) {
  await signInTo(page, of, user.email);
  await toRecoveryCode(page);
  await confirm(page, code, recoveryField(page));
  await expect(heading(page, accepted)).toBeVisible();
}

async function goOn(page: Page, saved = 'I have saved these codes') {
  await page.getByLabel(saved).check();
  await button(page, 'Continue').click();
}

const goOnWithOne = (page: Page) => goOn(page, 'I have saved this code');

/** At the Enrolment after the choice: confirms the new app and hands back its secret. */
async function confirmNewApp(page: Page) {
  await screen(page, replace);
  const secret = await secretOf(page);
  await confirm(page, totp(secret));
  await screen(page, 'Keep your recovery codes');
  return secret;
}

/** The ways of the choice, as their buttons are named, in their order. */
const ways = (page: Page) => page.locator('.ae-choices button span').allTextContents();

/** Fails where a line of the list is broken in two, or goes beyond its box. */
async function expectWholeCodes(page: Page) {
  const broken = await page.locator('.ae-codes li').evaluateAll((items) =>
    items.filter((item) => {
      const range = document.createRange();
      range.selectNodeContents(item);
      return range.getClientRects().length !== 1 || item.scrollWidth > item.clientWidth;
    }),
  );
  expect(broken).toHaveLength(0);
}

test('a Recovery Code, and a new authenticator app in the place of the lost one', async ({
  page,
}) => {
  const user = await enrolledUser(tenant);
  const code = user.recoveryCodes[0]!;
  expect(code).toMatch(wholeCode);
  const addresses: string[] = [];
  page.on('request', (request) => addresses.push(request.url()));

  await signInTo(page, tenant, user.email);
  await page.setViewportSize({ width: 360, height: 780 });
  await toRecoveryCode(page);
  await expect(
    page.getByText(
      'Enter one of the codes you saved when you added your authenticator app. Each works once',
    ),
  ).toBeVisible();
  await recoveryField(page).fill(code);
  // The whole of it is in sight on the width of a phone.
  expect(
    await recoveryField(page).evaluate((field) => field.scrollWidth - field.clientWidth),
  ).toBeLessThanOrEqual(0);
  await axe(page);
  await button(page, 'Confirm').click();

  await expect(heading(page, accepted)).toBeFocused();
  await expect(
    page.getByText(
      'That code is used up, and we have sent you an email about it. ' +
        'Choose what to do about your authenticator app',
    ),
  ).toBeVisible();
  expect(await ways(page)).toEqual([replace, keep]);
  await expect(way(page, replace)).toHaveAccessibleName(
    `${replace} For a lost or new phone. The app you had stops working once the new one is confirmed`,
  );
  await expect(way(page, keep)).toHaveAccessibleName(
    `${keep} You still have it. You get one new recovery code in place of the one you used`,
  );
  await expect(way(page, replace)).not.toHaveClass(/ae-plain/);
  await expect(way(page, keep)).toHaveClass(/ae-plain/);
  expect(await cookieNames(page)).not.toContain(sessionCookie);
  await expectNotStored(page);
  await axe(page);
  await way(page, replace).click();

  await screen(page, replace);
  await expect(
    page.getByText('The app you had stops working once you confirm a code from this one'),
  ).toBeVisible();
  await expect(button(page, instead)).toBeVisible();
  const secret = await secretOf(page);
  expect(secret).not.toBe(user.secret);
  await axe(page);
  await confirm(page, totp(secret));

  await screen(page, 'Keep your recovery codes');
  await expect(page.getByText('any codes you had before no longer work')).toBeVisible();
  const codes = await codesOf(page);
  expect(codes).toHaveLength(10);
  for (const one of codes) expect(one).toMatch(wholeCode);
  await expectWholeCodes(page);
  await axe(page);
  await goOn(page);
  await signedIn(page, tenant);
  for (const text of [code, ...codes, secret]) {
    expect(addresses.join(' ')).not.toContain(text);
    expect(await logOf('recovery')).not.toContain(text);
  }

  // The app they had is refused at the next sign-in, and the new one is taken.
  await page.context().clearCookies();
  await signInTo(page, tenant, user.email);
  await screen(page, 'Confirm it is you');
  await confirm(page, totp(user.secret, 1));
  await expect(alert(page)).toHaveText('That code was not accepted. Try again');
  await expect(codeField(page)).toHaveValue('');
  await confirm(page, totp(secret, 1));
  await signedIn(page, tenant);
});

test('a person who keeps their app is shown one new code, which works', async ({ page }) => {
  const user = await enrolledUser(tenant);
  const addresses: string[] = [];
  page.on('request', (request) => addresses.push(request.url()));
  // With small letters, and spaces in the place of the hyphens.
  await toChoice(page, user, ` ${user.recoveryCodes[0]!.toLowerCase().replaceAll('-', ' ')} `);
  await way(page, keep).click();

  await screen(page, 'Keep your new recovery code');
  await expect(heading(page, 'Keep your new recovery code')).toBeFocused();
  await expect(
    page.getByText(
      'It takes the place of the one you just used. Your other codes still work, ' +
        'and this is the only time we show it',
    ),
  ).toBeVisible();
  const codes = await codesOf(page);
  expect(codes).toHaveLength(1);
  const [fresh] = codes;
  expect(fresh).toMatch(wholeCode);
  expect(user.recoveryCodes).not.toContain(fresh);
  await expectNotStored(page);
  await ready(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await expectWholeCodes(page);
  await axe(page);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await button(page, 'Copy').click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${fresh}\n`);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download').click(),
  ]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(`${fresh}\n`);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('No.'));
  });
  await button(page, 'Copy').click();
  await expect(page.getByRole('status')).toHaveText(
    'Copying did not work here. Select the code and copy it, or download it',
  );

  await button(page, 'Continue').click();
  await expect(page.getByText('Save the code, then tick the box')).toBeVisible();
  await goOnWithOne(page);
  await signedIn(page, tenant);
  expect(addresses.join(' ')).not.toContain(fresh);
  expect(await logOf('recovery')).not.toContain(fresh);

  await page.context().clearCookies();
  await toChoice(page, user, fresh);
});

test('at the Enrolment after the choice a person keeps their app after all', async ({ page }) => {
  const user = await enrolledUser(tenant);
  await toChoice(page, user);
  await way(page, replace).click();
  await screen(page, replace);
  await button(page, instead).click();

  await screen(page, 'Keep your new recovery code');
  expect(await codesOf(page)).toHaveLength(1);
  await goOnWithOne(page);
  await signedIn(page, tenant);

  // The app they had goes on counting.
  await page.context().clearCookies();
  await signInTo(page, tenant, user.email);
  await screen(page, 'Confirm it is you');
  await confirm(page, totp(user.secret, 1));
  await signedIn(page, tenant);
});

test('where the policy is off, the app can be removed, and no second step follows', async ({
  page,
}) => {
  const user = await enrolledUser(tenant);
  await configure({ second_factor_policy: 'off' });
  await toChoice(page, user);
  expect(await ways(page)).toEqual([remove, keep]);
  await expect(way(page, remove)).toHaveAccessibleName(
    `${remove} From now on you sign in without a second step`,
  );
  await expect(way(page, remove)).not.toHaveClass(/ae-plain/);
  await axe(page);
  await way(page, remove).click();
  await signedIn(page, tenant);

  await page.context().clearCookies();
  await signInTo(page, tenant, user.email);
  await signedIn(page, tenant);
});

test('a code that is not whole is not sent, and one of ten characters is', async ({ page }) => {
  const user = await enrolledUser(tenant);
  await signInTo(page, tenant, user.email);
  await toRecoveryCode(page);
  const posted: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posted.push(request.postData() ?? '');
  });
  for (const part of ['ABCDE-2345', 'ABCDE-23456-FG', 'ABCDE-23456-FGHJ']) {
    await confirm(page, part, recoveryField(page));
    await expect(recoveryField(page)).toHaveAccessibleDescription(
      'Enter the whole code, such as ABCDE-23456-FGHJK',
    );
    await expect(recoveryField(page)).toBeFocused();
  }
  expect(posted).toEqual([]);

  // A code of the older shape, which this User does not have: it is sent, as fifteen are.
  await confirm(page, ' abcde-23456 ', recoveryField(page));
  await screen(page, 'Confirm it is you');
  await expect(alert(page)).toHaveText('That code was not accepted. Try again');
  expect(posted).toHaveLength(1);
  expect(posted[0]).toContain('recovery_code=abcde23456');
});

/** What the three ways lead to, up to the step that follows them. */
const take = {
  'a new app': async (page: Page) => {
    await way(page, replace).click();
    await confirmNewApp(page);
    await goOn(page);
  },
  'the app they have': async (page: Page) => {
    await way(page, keep).click();
    await screen(page, 'Keep your new recovery code');
    await goOnWithOne(page);
  },
  'no app': async (page: Page) => {
    await way(page, remove).click();
  },
};
const policyOf = (way: string) => (way === 'no app' ? 'off' : 'required');

for (const [way, go] of Object.entries(take)) {
  test(`a missing number is asked for after the choice of ${way}`, async ({ page }) => {
    const user = await enrolledUser(tenant);
    await configure({
      required_identifier_kinds: ['phone'],
      second_factor_policy: policyOf(way),
    });
    await toChoice(page, user);
    await go(page);

    await screen(page, 'Add a phone number');
    const number = newPhone();
    await page.getByLabel('Phone number').fill(number);
    await button(page, 'Send code').click();
    await screen(page, 'Enter the 6-digit code');
    await confirm(page, (await message(number)).code!);
    await signedIn(page, tenant);
  });

  test(`a required Trait is asked for after the choice of ${way}`, async ({ page }) => {
    const user = await enrolledUser(tenant);
    const schema = (required: string[]) =>
      setTraits(
        env('E2E_AUTH_ENGINE_URL'),
        keysOf(tenant)[1],
        { nickname: { type: 'string', title: 'Nickname' } },
        required,
      );
    await schema(['nickname']);
    try {
      await configure({
        required_traits_at_sign_in: 'enabled',
        second_factor_policy: policyOf(way),
      });
      await toChoice(page, user);
      await go(page);

      await screen(page, 'A little more about you');
      await page.getByLabel('Nickname').fill('Ada');
      await button(page, 'Continue').click();
      await signedIn(page, tenant);
    } finally {
      // Or no User of a later test could be made without one.
      await schema([]);
    }
  });
}

for (const way of [...Object.keys(take), 'cancel'] as (keyof typeof take | 'cancel')[]) {
  test(`a sign-in for another application goes back to it after ${way}`, async ({ page }) => {
    const of = 'CONSENT_RECOVERY';
    const application = env('E2E_CONSENT_APP_URL');
    const user = await enrolledUser(of);
    if (way === 'no app') await configure({ second_factor_policy: 'off' }, of);
    await page.goto(`${application}/enter?${new URLSearchParams({ client: 'Vault' })}`);
    await expect(page.locator('.ae-show')).toBeVisible();
    await submit(page, user.email);
    await toRecoveryCode(page);
    await confirm(page, user.recoveryCodes[0]!, recoveryField(page));
    await expect(heading(page, accepted)).toBeVisible();
    await expect(button(page, 'Cancel')).toBeVisible();

    if (way === 'cancel') {
      await button(page, 'Cancel').click();
      await expect(page.getByRole('heading', { name: 'Not entered: access_denied' })).toBeVisible();
      return;
    }
    await take[way](page);
    await expect(page).toHaveURL(`${application}/inside?client=Vault`);
  });
}

test('a keeping that makes no new code goes straight on', async ({ page }) => {
  const user = await enrolledUser(tenant);
  await toChoice(page, user);
  // The person makes their codes anew elsewhere meanwhile.
  const { body } = await api(tenant, '/sessions', {
    pending_sign_in_token: await pendingToken(tenant, user.email),
    totp_code: totp(user.secret, 1),
  });
  const remade = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/user/recovery-codes`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': keysOf(tenant)[0],
      Authorization: `Bearer ${body['session_token']}`,
    },
  });
  expect(remade.status).toBe(200);

  await way(page, keep).click();
  await signedIn(page, tenant);
});

const states = {
  en: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    lost,
    field: 'Recovery code',
    confirm: 'Confirm',
    refused: 'That code was not accepted. Try again',
    wait: 'Too many tries. You can try again in',
    ended: 'This sign-in has ended. Sign in again',
    unavailable: 'That choice is not available now. Choose one of these',
    cannotReplace: 'A new authenticator app cannot be set up right now',
    replace,
    keep,
    remove,
    instead,
    back: 'Back to sign in',
    oneCode: 'Keep your new recovery code',
  },
  th: {
    email: 'อีเมล',
    password: 'รหัสผ่าน',
    signIn: 'เข้าสู่ระบบ',
    lost: 'แอปยืนยันตัวตนหาย? ใช้รหัสกู้คืน',
    field: 'รหัสกู้คืน',
    confirm: 'ยืนยัน',
    refused: 'ใช้รหัสนี้ไม่ได้ ลองอีกครั้ง',
    wait: 'ลองผิดหลายครั้งเกินไป',
    ended: 'การเข้าสู่ระบบครั้งนี้สิ้นสุดแล้ว กรุณาเข้าสู่ระบบใหม่',
    unavailable: 'ตอนนี้เลือกแบบนั้นไม่ได้แล้ว เลือกจากตัวเลือกด้านล่าง',
    cannotReplace: 'ตอนนี้ตั้งแอปยืนยันตัวตนใหม่ไม่ได้',
    replace: 'ตั้งแอปยืนยันตัวตนใหม่',
    keep: 'ใช้แอปเดิมต่อ',
    remove: 'เลิกใช้แอปยืนยันตัวตน',
    instead: 'ใช้แอปเดิมต่อแทน',
    back: 'กลับไปหน้าเข้าสู่ระบบ',
    oneCode: 'เก็บรหัสกู้คืนชุดใหม่',
  },
};

for (const [language, words] of Object.entries(states)) {
  test.describe(`what a person is told when it goes wrong (${language})`, () => {
    test.beforeEach(() => configure({ default_language: language }));

    /** From the password to the field of a Recovery Code, in the words of this language. */
    async function toField(page: Page, user: User) {
      await page.goto(`${originOf(tenant)}/login`);
      await expect(page.locator('.ae-show')).toBeVisible();
      await page.getByLabel(words.email).fill(user.email);
      await page.getByLabel(words.password, { exact: true }).fill(password);
      await button(page, words.signIn).click();
      await page.getByRole('link', { name: words.lost, exact: true }).click();
      await ready(page);
    }
    const give = async (page: Page, code: string) => {
      await page.getByLabel(words.field).fill(code);
      await button(page, words.confirm).click();
    };
    async function choose(page: Page, user: User) {
      await toField(page, user);
      await give(page, user.recoveryCodes[0]!);
      await expect(way(page, words.keep)).toBeVisible();
    }

    test('a wrong code', async ({ page }) => {
      const user = await enrolledUser(tenant);
      await toField(page, user);
      await give(page, 'AAAAA-AAAAA-AAAAA');
      await expect(alert(page)).toHaveText(words.refused);
    });

    test('too many of them', async ({ page }) => {
      const user = await enrolledUser(tenant);
      // Five failures for an account are free, and they are made elsewhere.
      const other = await pendingToken(tenant, user.email);
      await toField(page, user);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await api(tenant, '/sessions', {
          pending_sign_in_token: other,
          totp_code: wrongTotp(user.secret),
        });
      }
      await give(page, 'AAAAA-AAAAA-AAAAA');
      await page.getByRole('link', { name: words.lost, exact: true }).click();
      await ready(page);
      await give(page, 'AAAAA-AAAAA-AAAAA');
      await expect(alert(page)).toContainText(words.wait);
    });

    test('a sign-in that ended while they chose', async ({ page }) => {
      const user = await enrolledUser(tenant);
      await choose(page, user);
      // The backend of the Tenant clears the Second Factor, which ends what waits for the choice.
      await admin(tenant, 'DELETE', `/users/${user.id}/second-factor`);
      await way(page, words.keep).click();
      await expect(alert(page)).toHaveText(words.ended);
    });

    for (const [from, to, pressed, offered] of [
      ['required', 'off', 'replace', 'remove'],
      ['off', 'required', 'remove', 'replace'],
    ] as const) {
      test(`a way that was taken away: ${pressed}`, async ({ page }) => {
        const user = await enrolledUser(tenant);
        await configure({ second_factor_policy: from });
        await choose(page, user);
        await configure({ second_factor_policy: to });
        await way(page, words[pressed]).click();

        await expect(alert(page)).toHaveText(words.unavailable);
        // The heading takes the focus, and is read with the line over the buttons.
        await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
        await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(
          new RegExp(words.unavailable),
        );
        expect(await ways(page)).toEqual([words[offered], words.keep]);
        await axe(page);
        await way(page, words.keep).click();
        await expect(heading(page, words.oneCode)).toBeVisible();
      });
    }

    test('an app that cannot be replaced any more', async ({ page }) => {
      const user = await enrolledUser(tenant);
      await choose(page, user);
      await way(page, words.replace).click();
      await ready(page);
      const secret = await secretOf(page);
      await configure({ second_factor_policy: 'off' });
      await page.locator('input[name=code]').fill(totp(secret));
      await button(page, words.confirm).click();

      await expect(alert(page)).toHaveText(words.cannotReplace);
      await expect(page.locator('.ae-qr, .ae-secret, input[name=code]')).toHaveCount(0);
      await expect(button(page, words.back)).toBeVisible();
      await axe(page);
      await button(page, words.instead).click();
      await expect(heading(page, words.oneCode)).toBeVisible();
    });
  });
}

test('a Recovery works with the keyboard alone', async ({ page }) => {
  const user = await enrolledUser(tenant);
  const tabTo = async (target: ReturnType<Page['locator']>) => {
    for (let press = 0; press < 10; press += 1) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((element) => element === document.activeElement)) return;
    }
    await expect(target).toBeFocused();
  };
  await signInTo(page, tenant, user.email);
  await screen(page, 'Confirm it is you');
  await tabTo(page.getByRole('link', { name: lost }));
  await page.keyboard.press('Enter');
  await screen(page, 'Use a recovery code');
  await tabTo(recoveryField(page));
  await page.keyboard.type(user.recoveryCodes[0]!);
  await page.keyboard.press('Enter');

  await expect(heading(page, accepted)).toBeFocused();
  await tabTo(way(page, replace));
  await tabTo(way(page, keep));
  await page.keyboard.press('Enter');

  await screen(page, 'Keep your new recovery code');
  await tabTo(page.getByRole('checkbox'));
  await page.keyboard.press('Space');
  await tabTo(button(page, 'Continue'));
  await page.keyboard.press('Enter');
  await signedIn(page, tenant);
});
