// Signing in with a code, by email and by SMS, and with the link of the email, through a Browser
// Flow and against a released auth-engine. Every test runs with a script and without one.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { codeNumbers } from '../../stack/flow-codes.js';
import { alert, env, expectNoToken, message, record, targetSize } from '../support.js';
import { expectLogged, hasScript, password, test } from './support.js';

const sessionCookie = '__Host-auth_engine_session';
const wrongCode =
  'That code does not work. Check the latest one you received, or ask for a new one';
const brokenLink = 'This link can no longer be used. Go back and sign in again';
const signedInAlready =
  'This browser is signed in already. Continuing switches to the account of this link';
const resetDone =
  'Your password is set and every device is signed out. Sign in with the new password';

const addressOf = (name: string, info: TestInfo) => `${name}-${info.project.name}@example.com`;
const numbersOf = (info: TestInfo) => codeNumbers[info.project.name as keyof typeof codeNumbers];
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const codeField = (page: Page) => page.getByLabel('6-digit code');
const emailField = (page: Page) => page.getByLabel('Email');
const phoneField = (page: Page) => page.getByLabel('Phone number');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const session = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === sessionCookie);
const otherCode = (code: string) => (code === '000000' ? '111111' : '000000');

/** What the tab keeps of what was typed. */
const kept = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('ae-')));

/** A form that the script has taken over says for itself what is missing in it. */
async function ready(page: Page, info: TestInfo) {
  if (hasScript(info)) await expect(page.locator('form[novalidate]')).toBeVisible();
}

async function begin(page: Page, info: TestInfo, origin = env('E2E_FLOWS_CODES_URL')) {
  await page.goto(`${origin}/login`);
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await ready(page, info);
}

/** Goes to another way of the first step, by the link there is for it. */
async function choose(page: Page, info: TestInfo, way: string, name: string) {
  await link(page, way).click();
  await expect(heading(page, name)).toBeFocused();
  await ready(page, info);
}

const chooseEmail = (page: Page, info: TestInfo) =>
  choose(page, info, 'Get a code by email instead', 'Get a code by email');
const choosePhone = (page: Page, info: TestInfo) =>
  choose(page, info, 'Use a phone number instead', 'Sign in with your phone');

async function atCodeStep(page: Page, info: TestInfo) {
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
  await ready(page, info);
}

async function askByEmail(page: Page, info: TestInfo, email: string) {
  await begin(page, info);
  await chooseEmail(page, info);
  await emailField(page).fill(email);
  await button(page, 'Send code').click();
  await atCodeStep(page, info);
}

async function confirm(page: Page, code: string) {
  await codeField(page).fill(code);
  await button(page, 'Confirm').click();
}

async function signedIn(page: Page, origin = env('E2E_FLOWS_CODES_URL')) {
  await expect(page).toHaveURL(`${origin}/account`);
  expect(await session(page)).toMatchObject({ httpOnly: true, secure: true });
}

/** What was posted to auth-engine, as the forms of it were sent. */
function posted(page: Page) {
  const bodies: URLSearchParams[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/browser/flows/') && request.method() === 'POST') {
      bodies.push(new URLSearchParams(request.postData() ?? ''));
    }
  });
  return bodies;
}

test('a person signs in with a code sent by email', async ({ page }, info) => {
  const email = addressOf('code', info);
  const received = record(page);
  const addresses: string[] = [];
  page.on('request', (request) => addresses.push(request.url()));
  await begin(page, info);
  await emailField(page).fill(email);

  await chooseEmail(page, info);
  // What was typed goes along where there is a script to take it, and into no address.
  await expect(emailField(page)).toHaveValue(hasScript(info) ? email : '');
  await emailField(page).fill(email);
  await button(page, 'Send code').click();

  await atCodeStep(page, info);
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await expect(
    page.getByText(`If an account uses this address, we sent a code to ${email}`),
  ).toBeVisible();
  await expect(page.getByText('You can also open the link in the email')).toBeVisible();
  await expect(codeField(page)).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(codeField(page)).toHaveAttribute('inputmode', 'numeric');
  await expect(button(page, 'Use another email')).toBeVisible();
  const { code } = await message(email);
  await confirm(page, code!);

  await signedIn(page);
  await expectNoToken(page, await received());
  expect(addresses.join(' ')).not.toMatch(/example\.com|%40/);
});

test('a wrong code is said at its field, and the right one then works', async ({ page }, info) => {
  const email = addressOf('again', info);
  await askByEmail(page, info, email);
  const { code } = await message(email);
  await confirm(page, otherCode(code!));

  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
  await expect(codeField(page)).toBeFocused();
  await expect(codeField(page)).toHaveValue('');
  await confirm(page, code!);
  await signedIn(page);
});

test('a code pasted with a space in it uses up no try', async ({ page }, info) => {
  const email = addressOf('spaced', info);
  await askByEmail(page, info, email);
  const posts = posted(page);
  const { code } = await message(email);
  const spaced = `${code!.slice(0, 3)} ${code!.slice(3)}`;

  if (hasScript(info)) {
    await codeField(page).fill(code!.slice(0, 3));
    await button(page, 'Confirm').click();
    await expect(codeField(page)).toHaveAccessibleDescription('Enter the 6 digits of the code');
    expect(posts).toHaveLength(0);
    await confirm(page, spaced);
    expect(posts.map((body) => body.get('code'))).toEqual([code]);
  } else {
    // auth-engine takes six digits and nothing else, so the browser is asked to hold it back.
    await confirm(page, spaced);
    await expect(codeField(page)).toHaveValue(spaced);
    expect(await codeField(page).evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(
      false,
    );
    expect(posts).toHaveLength(0);
    await confirm(page, `${code!.slice(0, 3)}-${code!.slice(3)}`);
    expect(posts).toHaveLength(0);
    await confirm(page, code!);
  }
  await signedIn(page);
});

test('another code is asked for, at once or when the countdown is over', async ({ page }, info) => {
  const email = addressOf('resend', info);
  if (hasScript(info)) await page.clock.install();
  await askByEmail(page, info, email);
  const posts = posted(page);

  if (hasScript(info)) {
    await expect(
      page.getByText(/^You can send again in (60 seconds|\d+ seconds|1 minute)$/),
    ).toBeVisible();
    await expect(button(page, 'Send again')).toHaveCount(0);
    await page.clock.fastForward(61_000);
  }
  await button(page, 'Send again').click();

  // auth-engine has not seen a minute go by, and says how long is left.
  await expect(alert(page)).toContainText('Not yet. You can try again in');
  expect(posts.map((body) => body.get('method'))).toEqual(['new_code']);
  await ready(page, info);
  // The code in hand works.
  await confirm(page, (await message(email)).code!);
  await signedIn(page);
});

test('another address can be used, with the first one given back', async ({ page }, info) => {
  const email = addressOf('other', info);
  await askByEmail(page, info, email);

  await button(page, 'Use another email').click();

  await expect(heading(page, 'Get a code by email')).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await ready(page, info);
  // And the way to the password keeps it too.
  await choose(page, info, 'Use a password instead', 'Sign in');
  await expect(emailField(page)).toHaveValue(email);
});

test('an address with no account is shown as one that has an account', async ({ page }, info) => {
  const card = async (email: string) => {
    await page.context().clearCookies();
    await askByEmail(page, info, email);
    // The countdown is a matter of the clock.
    const text = await page.locator('.ae-card').innerText();
    return text.replace(email, 'the address').replace(/\d+ (seconds?|minute)/, 'a while');
  };

  const known = await card(addressOf('same', info));
  const unknown = await card(addressOf('nobody', info));

  expect(unknown).toBe(known);
  await confirm(page, '000000');
  await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
});

test('a number typed as it is written in the default country gets a code by SMS', async ({
  page,
}, info) => {
  const number = numbersOf(info).sms;
  await begin(page, info);
  // Kept on the way to the phone, which has no field for it.
  await emailField(page).fill('typed@example.com');
  await choosePhone(page, info);
  await expect(phoneField(page)).toHaveAttribute('type', 'tel');
  await expect(phoneField(page)).toHaveAccessibleDescription(
    hasScript(info)
      ? 'For a number in another country, start with + and the country code'
      : 'Start with + and the country code, such as +66812345678',
  );
  const posts = posted(page);
  // Without a script nothing reads the number, which is typed with its country code.
  await phoneField(page).fill(
    hasScript(info) ? `0${number.slice(3, 5)} ${number.slice(5, 8)} ${number.slice(8)}` : number,
  );
  if (hasScript(info)) await expect(phoneField(page)).toHaveValue('081 234 5678');
  await button(page, 'Send code').click();

  await atCodeStep(page, info);
  expect(posts.map((body) => body.get('phone'))).toEqual([number]);
  await expect(
    page.getByText(`If an account uses this number, we sent a code to ${number}`),
  ).toBeVisible();
  // With a script, only the number as it was typed, for the way back.
  expect(await kept(page)).toEqual(
    hasScript(info) ? [expect.stringMatching(/^ae-phone:flw_/)] : [],
  );
  // An SMS has no link.
  await expect(page.getByText('open the link')).toHaveCount(0);
  await expect(button(page, 'Use another number')).toBeVisible();
  await confirm(page, (await message(number)).code!);
  await signedIn(page);
  expect(await kept(page)).toEqual([]);
});

test('nothing that was typed stays in the tab after signing in with a password', async ({
  page,
}, info) => {
  await begin(page, info);
  await choosePhone(page, info);
  await phoneField(page).fill('081 999');
  await choose(page, info, 'Use email instead', 'Sign in');
  expect(await kept(page)).toHaveLength(hasScript(info) ? 1 : 0);

  await emailField(page).fill(addressOf('same', info));
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in').click();

  await signedIn(page);
  expect(await kept(page)).toEqual([]);
});

test('a number that is none, or is not sent to, is said under its field', async ({
  page,
}, info) => {
  await begin(page, info);
  await choosePhone(page, info);
  const posts = posted(page);
  const refused = async (typed: string, said: string) => {
    await phoneField(page).fill(typed);
    await button(page, 'Send code').click();
    await expect(phoneField(page)).toHaveAccessibleDescription(new RegExp(`${said}$`));
    await expect(phoneField(page)).toBeFocused();
    await ready(page, info);
    // What the person typed, and not what was posted for them.
    await expect(phoneField(page)).toHaveValue(typed);
  };

  await refused('081 234', 'That number is not right. Check it and try again');
  // With a script nothing is posted for it.
  expect(posts).toHaveLength(hasScript(info) ? 0 : 1);
  await refused(
    hasScript(info) ? '+1 213 373 4253' : '+12133734253',
    'We cannot send a code to this number',
  );
  expect(posts.at(-1)!.get('phone')).toBe('+12133734253');
  await expect(heading(page, 'Sign in with your phone')).toBeVisible();
});

/** Whether the numbering rules have been fetched, once the page has settled. */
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
}, info) => {
  test.skip(!hasScript(info), 'Only a script fetches them.');
  const loaded = numberingLoaded(page);
  await begin(page, info);
  await chooseEmail(page, info);
  expect(await loaded()).toBe(false);

  await choosePhone(page, info);
  await expect.poll(loaded).toBe(true);
});

test('without a default country the phone screen loads no data and guesses nothing', async ({
  page,
}, info) => {
  const loaded = numberingLoaded(page);
  await begin(page, info, env('E2E_FLOWS_PHONE_URL'));
  await phoneField(page).fill('081 234 0004');
  await button(page, 'Send code').click();
  await expect(phoneField(page)).toHaveAttribute('aria-invalid', 'true');
  if (hasScript(info)) expect(await loaded()).toBe(false);
});

test('a number that starts with + needs no default country', async ({ page }, info) => {
  // One number for both projects, and one code a minute.
  test.skip(!hasScript(info), 'The same is posted with a script and without one.');
  await begin(page, info, env('E2E_FLOWS_PHONE_URL'));
  await phoneField(page).fill('+66 81 234 0004');
  await button(page, 'Send code').click();
  await atCodeStep(page, info);
  await confirm(page, (await message('+66812340004')).code!);
  await signedIn(page, env('E2E_FLOWS_PHONE_URL'));
});

test('when no SMS can be sent, no number of seconds is made up', async ({ page }, info) => {
  await begin(page, info, env('E2E_FLOWS_NO_SMS_URL'));
  await page.getByLabel('เบอร์โทรศัพท์').fill('+66812340009');
  await button(page, 'ส่งรหัส').click();

  await expect(alert(page)).toHaveText('ขณะนี้ส่ง SMS ไม่ได้ ลองใหม่ภายหลัง');
});

test('after too many wrong codes, a wait is told', async ({ page }, info) => {
  const email = addressOf('guesses', info);
  await askByEmail(page, info, email);
  const { code } = await message(email);

  // Five failures for an address are free.
  for (let attempt = 1; attempt <= 7; attempt += 1) {
    const posted = page.waitForResponse((response) => response.request().method() === 'POST');
    await confirm(page, otherCode(code!));
    await posted;
    await page.waitForLoadState();
    await ready(page, info);
  }

  // The flow does not say whether a code was asked for or typed, so the words fit both.
  await expect(alert(page)).toContainText('Not yet. You can try again in');
  // The right code is refused too while it lasts.
  await confirm(page, code!);
  await expect(alert(page)).toContainText('Not yet. You can try again in');
});

test('the screens of a code fit in 320px', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  await begin(page, info);
  await choosePhone(page, info);
  await fits();
  await choose(page, info, 'Use email instead', 'Sign in');
  await chooseEmail(page, info);
  await fits();
  // No account: the screen is the same, and the long address wraps.
  await emailField(page).fill(`${'long'.repeat(12)}@example.com`);
  await button(page, 'Send code').click();
  await atCodeStep(page, info);
  await fits();
});

test('the screen of a link fits in 320px, reads in dark, and works by keyboard', async ({
  page,
}, info) => {
  const email = addressOf('linked', info);
  await begin(page, info);
  await chooseEmail(page, info);
  await emailField(page).fill(email);
  await button(page, 'Send code').click();
  await atCodeStep(page, info);
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.setViewportSize({ width: 320, height: 640 });

  await page.goto((await message(email)).link!);

  await expect(heading(page, 'Continue signing in')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  if (hasScript(info)) {
    await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
    const results = await new AxeBuilder({ page })
      .options(targetSize)
      .include('.ae-root')
      .analyze();
    expect(results.violations).toEqual([]);
  }
  await page.keyboard.press('Tab');
  await expect(button(page, 'Sign in')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/account$/);
});

test('the whole way by code works with the keyboard alone', async ({ page }, info) => {
  const email = addressOf('keyboard', info);
  await begin(page, info);
  const offered = link(page, 'Get a code by email instead');
  for (let press = 0; press < 8; press += 1) {
    await page.keyboard.press('Tab');
    if (await offered.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(offered).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Get a code by email')).toBeFocused();
  await ready(page, info);
  await page.keyboard.press('Tab');
  await expect(emailField(page)).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Enter the 6-digit code')).toBeFocused();
  await ready(page, info);
  await page.keyboard.press('Tab');
  await expect(codeField(page)).toBeFocused();
  await page.keyboard.type((await message(email)).code!);
  await page.keyboard.press('Enter');

  await signedIn(page);
});

test('a number typed on one way is there on coming back to it', async ({ page }, info) => {
  test.skip(!hasScript(info), 'Without a script nothing can take it there.');
  await begin(page, info);
  await choosePhone(page, info);
  await phoneField(page).fill('081 999');

  await choose(page, info, 'Use email instead', 'Sign in');
  await choosePhone(page, info);

  await expect(phoneField(page)).toHaveValue('081 999');
});

test('a second press while the numbering rules are fetched posts once', async ({ page }, info) => {
  test.skip(!hasScript(info), 'Only a script fetches them.');
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = false;
  await page.route('**/*.js', async (route) => {
    const response = await route.fetch();
    // A key of the data of libphonenumber-js.
    if ((await response.text()).includes('country_calling_codes')) {
      asked = true;
      await held;
    }
    await route.fulfill({ response });
  });
  let posts = 0;
  await page.route('**/browser/flows/**', (route) => {
    posts += 1;
    return route.fulfill({ status: 204 });
  });
  await begin(page, info);
  await choosePhone(page, info);
  await expect.poll(() => asked).toBe(true);
  await phoneField(page).fill(numbersOf(info).typed);

  await button(page, 'Send code').click();
  await button(page, 'Send code').click();
  await phoneField(page).press('Enter');
  expect(posts).toBe(0);
  release();

  await expect.poll(() => posts).toBe(1);
  await expect(button(page, 'Send code')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Send code').click({ force: true });
  expect(posts).toBe(1);
  // A script that is still on its way when the test ends is nobody's concern.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a way that is pressed while the rules are fetched sends no SMS', async ({ page }, info) => {
  test.skip(!hasScript(info), 'Only a script fetches them.');
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = false;
  await page.route('**/*.js', async (route) => {
    const response = await route.fetch();
    if ((await response.text()).includes('country_calling_codes')) {
      asked = true;
      await held;
    }
    await route.fulfill({ response });
  });
  let posts = 0;
  await page.route('**/browser/flows/**', (route) => {
    posts += 1;
    return route.fulfill({ status: 204 });
  });
  await begin(page, info);
  await choosePhone(page, info);
  await expect.poll(() => asked).toBe(true);
  // The page of the other way is slow to come, so that this one is still there.
  let arrive = () => {};
  const slow = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/way=password/, async (route) => {
    await slow;
    await route.continue();
  });
  await phoneField(page).fill(numbersOf(info).typed);
  await button(page, 'Send code').click();
  await link(page, 'Use email instead').click({ noWaitAfter: true });
  const fetched = page.waitForEvent('requestfinished', (request) => request.url().endsWith('.js'));
  release();
  await fetched;
  // The rules are there, and whatever would be posted has been.
  // Not asked of the page, which answers nothing while it waits for the next one.
  await page.waitForTimeout(500);
  expect(posts).toBe(0);
  arrive();

  await expect(heading(page, 'Sign in')).toBeVisible();
  expect(posts).toBe(0);
  // A script that is still on its way when the test ends is nobody's concern.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a way that Turnstile guards is left out, and the developer is told', async ({
  page,
}, info) => {
  await begin(page, info, env('E2E_FLOWS_GUARDED_URL'));

  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(link(page, 'Get a code by email instead')).toHaveCount(0);
  await expectLogged(
    'guarded',
    'The way "email_code" of a flow is guarded with Turnstile and is left out. Set `turnstileSiteKey`',
  );
});

for (const [where, name] of [
  ['the browser that asked', 'link'],
  ['another browser', 'elsewhere'],
] as const) {
  test(`the link opened in ${where} signs nobody in until the button is pressed`, async ({
    page,
    browser,
    javaScriptEnabled,
  }, info) => {
    const email = addressOf(name, info);
    await askByEmail(page, info, email);
    const mailed = (await message(email)).link!;
    // Of the pages, and of auth-engine there, with no setting of the Tenant for it.
    expect(mailed).toContain(`${env('E2E_FLOWS_CODES_URL')}/v1/tenants/`);
    const context =
      name === 'link'
        ? undefined
        : await browser.newContext({ javaScriptEnabled: !!javaScriptEnabled });
    const opened = context ? await context.newPage() : page;

    await opened.goto(mailed);

    await expect(opened).toHaveURL(/\/login\?flow=flw_/);
    await expect(heading(opened, 'Continue signing in')).toBeVisible();
    await expect(opened.getByRole('button')).toHaveCount(1);
    await expect(opened.getByText(signedInAlready)).toHaveCount(0);
    expect(await session(opened)).toBeUndefined();
    await button(opened, 'Sign in').click();
    await signedIn(opened);
    await context?.close();
  });
}

test('the link says that somebody is signed in already', async ({ page }, info) => {
  const email = addressOf('here', info);
  await askByEmail(page, info, email);
  const mailed = (await message(email)).link!;
  await confirm(page, (await message(email)).code!);
  await signedIn(page);
  const first = (await session(page))!.value;

  await page.goto(mailed);

  await expect(page.getByText(signedInAlready)).toBeVisible();
  await expect(heading(page, 'Continue signing in')).toHaveAccessibleDescription(
    new RegExp(signedInAlready),
  );
  expect((await session(page))!.value).toBe(first);
});

test('after a press that failed there is only the way back', async ({ page }, info) => {
  const email = addressOf('used', info);
  await askByEmail(page, info, email);
  const { link: mailed, code } = await message(email);
  await confirm(page, code!);
  await signedIn(page);
  await page.context().clearCookies();

  // Opened like any other: nothing is judged until the press.
  await page.goto(mailed!);
  await button(page, 'Sign in').click();

  await expect(alert(page)).toHaveText(brokenLink);
  await expect(button(page, 'Sign in')).toHaveCount(0);
  expect(await session(page)).toBeUndefined();
  await button(page, 'Back to sign in').click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

test('a way that cannot send is not available, and its form is the one shown', async ({
  page,
}, info) => {
  await begin(page, info, env('E2E_FLOWS_UNSENT_URL'));
  await chooseEmail(page, info);
  await emailField(page).fill('ada@example.com');
  await button(page, 'Send code').click();

  await expect(alert(page)).toHaveText('Signing in is not available');
  await expect(heading(page, 'Get a code by email')).toBeVisible();
  await expect(emailField(page)).toHaveValue('ada@example.com');
  await expect(emailField(page)).toBeFocused();
  await expectLogged('unsent', 'A sign_in flow was answered with "smtp_sender_not_configured".');
  // Another way says nothing of this one.
  await choose(page, info, 'Use a password instead', 'Sign in');
  await expect(alert(page)).toBeEmpty();
});

test('a wrong password is still said on the form of the password', async ({ page }, info) => {
  await begin(page, info);
  await emailField(page).fill(addressOf('same', info));
  await page.getByLabel('Password', { exact: true }).fill(`not ${password}`);
  await button(page, 'Sign in').click();

  await expect(alert(page)).toHaveText('The email or password is not right');
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

test('every way says that the password was set, after a reset', async ({ page }, info) => {
  const email = addressOf('reset', info);
  const notice = page.locator('.ae-notice');
  await begin(page, info);
  // Typed on another way, and left in this flow when the person asks for a new password.
  await choosePhone(page, info);
  await phoneField(page).fill('081 999');
  await choose(page, info, 'Use email instead', 'Sign in');
  await link(page, 'Forgot password?').click();
  await emailField(page).fill(email);
  await button(page, 'Send link').click();
  await expect(heading(page, 'Check your email')).toBeVisible();
  await page.goto((await message(email)).link!);
  if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
  await page.getByLabel('New password', { exact: true }).fill('a password chosen anew');
  await button(page, 'Save password').click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await ready(page, info);
  await expect(notice).toHaveText(resetDone);
  await expect(link(page, 'Forgot password?')).toBeVisible();

  await chooseEmail(page, info);
  await expect(notice).toHaveText(resetDone);
  await expect(heading(page, 'Get a code by email')).toHaveAccessibleDescription(
    new RegExp(resetDone),
  );
  // It is of the password form alone.
  await expect(link(page, 'Forgot password?')).toHaveCount(0);

  await choose(page, info, 'Use a password instead', 'Sign in');
  await expect(notice).toHaveText(resetDone);
  await choosePhone(page, info);
  await expect(notice).toHaveText(resetDone);
  // Refused, the flow has not gone on, and the answer is shown on the form that was sent.
  await phoneField(page).fill('+12133734253');
  await button(page, 'Send code').click();
  await expect(phoneField(page)).toHaveAccessibleDescription(/We cannot send a code/);
  await expect(notice).toHaveText(resetDone);

  // A code that is left leads back to its own form, also after a reset.
  await choose(page, info, 'Use email instead', 'Sign in');
  await chooseEmail(page, info);
  await emailField(page).fill(email);
  await button(page, 'Send code').click();
  await expect(heading(page, 'Enter the 6-digit code')).toBeVisible();
  await button(page, 'Use another email').click();
  await expect(heading(page, 'Get a code by email')).toBeVisible();

  await choose(page, info, 'Use a password instead', 'Sign in');
  await emailField(page).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('a password chosen anew');
  await button(page, 'Sign in').click();
  await signedIn(page);
  expect(await kept(page)).toEqual([]);
});

test('a Tenant of phone numbers only starts with the phone', async ({ page }, info) => {
  await begin(page, info, env('E2E_FLOWS_PHONE_URL'));

  await expect(heading(page, 'Sign in with your phone')).toBeVisible();
  await expect(page.locator('input[type=password]')).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(0);
  await expect(phoneField(page)).toHaveAccessibleDescription(
    'Start with + and the country code, such as +66812345678',
  );
});

test.describe('with a script', () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false);

  // axe is a script, and the page without one has the same elements.
  for (const theme of ['light', 'dark'] as const) {
    test(`the screens of codes pass the accessibility check in ${theme}`, async ({
      page,
    }, info) => {
      const email = addressOf(theme === 'light' ? 'light' : 'nobody-dark', info);
      const violations = async () => {
        await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
        return (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze())
          .violations;
      };
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
      await begin(page, info);
      await choosePhone(page, info);
      expect(await violations()).toEqual([]);
      await choose(page, info, 'Use email instead', 'Sign in');
      await chooseEmail(page, info);
      expect(await violations()).toEqual([]);
      await emailField(page).fill(email);
      await button(page, 'Send code').click();
      await atCodeStep(page, info);
      expect(await violations()).toEqual([]);
      await confirm(page, '000000');
      await expect(codeField(page)).toHaveAccessibleDescription(wrongCode);
      expect(await violations()).toEqual([]);
      if (theme !== 'light') return;
      await page.goto((await message(email)).link!);
      await expect(heading(page, 'Continue signing in')).toBeVisible();
      expect(await violations()).toEqual([]);
    });
  }
});
