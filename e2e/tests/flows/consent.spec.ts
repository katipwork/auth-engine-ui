// Consent, and a sign-in that is for another application, against a released auth-engine that is
// an OAuth2 provider. Every test runs with a script and without one.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { sessionsOf } from '../../stack/tenants.js';
import { newPhone, totp } from '../second-factor.js';
import { alert, env, message, targetSize } from '../support.js';
import { hasScript, password, submit, submitButton } from './support.js';

const site = () => env('E2E_CONSENT_URL');
const app = () => env('E2E_CONSENT_APP_URL');
const api = () => env('E2E_CONSENT_API_URL');
const sessionCookie = '__Host-auth_engine_session';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const lead = (page: Page) => page.locator('.ae-lead');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const inside = (page: Page) => page.getByRole('heading', { name: 'Inside' });
const refused = (page: Page) =>
  expect(page.getByRole('heading', { name: 'Not entered: access_denied' })).toBeVisible();
const remember = (page: Page) => page.getByRole('checkbox', { name: /Remember this/ });
const wants = (page: Page) => page.locator('.ae-wants li');

interface User {
  id: string;
  email: string;
}

async function call(path: string, key: string, body: object, token?: string) {
  const response = await fetch(`${api()}/v1${path}`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env(key),
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  expect(response.ok, `${path}: ${response.status}`).toBe(true);
  return (await response.json()) as Record<string, string>;
}

/** A User of this test alone: what one remembers is nobody else's. */
async function newUser(info: TestInfo, key = 'E2E_CONSENT_SECRET_KEY'): Promise<User> {
  const email = `${info.project.name}-${Math.random().toString(36).slice(2)}@example.com`;
  const { id } = await call('/admin/users', key, { email, password });
  return { id: id!, email };
}

/** One who has added a number too, as a person does from their settings. */
async function userWithPhone(info: TestInfo) {
  const user = await newUser(info);
  const phone = `+668${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  const key = 'E2E_CONSENT_PUBLISHABLE_KEY';
  const { session_token: token } = await call('/sessions', key, { email: user.email, password });
  const { identifier_id: added } = await call('/user/identifiers', key, { phone }, token);
  const { code } = await message(phone);
  await call(`/user/identifiers/${added}/verification`, key, { code }, token);
  return { ...user, phone };
}

/** Waits until the script has taken over the forms, where there is a script. */
async function hydrated(page: Page, info: TestInfo) {
  await page.waitForLoadState('load');
  if (!hasScript(info)) return;
  await page.waitForFunction(() => {
    const form = document.querySelector('.ae-root form');
    return !form || Object.keys(form).some((key) => key.startsWith('__react'));
  });
}

interface Entering {
  client?: string;
  scope?: string;
  [extra: string]: string | undefined;
}

/** Enters the application, which sends the browser to the provider. */
async function enter(page: Page, { client = 'Board', scope, ...extra }: Entering = {}) {
  const query = new URLSearchParams({ client, scope: scope ?? 'openid email' });
  for (const [name, value] of Object.entries(extra)) query.set(name, value!);
  await page.goto(`${app()}/enter?${query}`);
}

async function signIn(page: Page, info: TestInfo, user: User) {
  await expect(submitButton(page)).toBeVisible();
  await hydrated(page, info);
  await submit(page, user.email);
}

/** As far as the consent page, signed in as `user`. */
async function ask(page: Page, info: TestInfo, user: User, entering?: Entering) {
  await enter(page, entering);
  await signIn(page, info, user);
  await atConsent(page, info);
}

async function atConsent(page: Page, info: TestInfo) {
  await expect(page).toHaveURL(/\/flows\/consent\?consent_challenge=occ_/);
  await hydrated(page, info);
}

test('an application is told of a person once they allow it', async ({ page }, info) => {
  const user = await newUser(info);
  await enter(page);
  await expect(lead(page)).toHaveText('to continue to Board');
  await signIn(page, info, user);
  await atConsent(page, info);

  await expect(heading(page)).toHaveText('Board wants to use your account');
  await expect(lead(page)).toHaveText(`Signed in as ${user.email}`);
  await expect(wants(page)).toHaveText([
    'Know who you areYour account id at Tea House',
    `See your email address${user.email}`,
  ]);
  await expect(remember(page)).toBeChecked();
  const posted = page.waitForRequest((request) => request.method() === 'POST');
  await button(page, 'Allow').click();

  // By the script where there is one, and by the browser itself where there is none.
  expect((await posted).headers()['next-action'] !== undefined).toBe(hasScript(info));
  await expect(inside(page)).toBeVisible();
});

test('every scope has words, or is shown by its name', async ({ page }, info) => {
  const user = await userWithPhone(info);
  await ask(page, info, user, { scope: 'openid phone offline_access read:orders' });

  await expect(wants(page)).toHaveText([
    'Know who you areYour account id at Tea House',
    `See your phone number${user.phone}`,
    'Keep this access while you are away',
    'read:orders',
  ]);
  // No scope asks for it, so the address is said once: who is signed in.
  await expect(wants(page).filter({ hasText: user.email })).toHaveCount(0);
});

test('refusing brings the person back to the application, which is told so', async ({
  page,
}, info) => {
  await ask(page, info, await newUser(info));
  await button(page, 'Do not allow').click();
  await refused(page);
});

test('what is remembered is not asked again, and what is not is', async ({ page }, info) => {
  await ask(page, info, await newUser(info));
  await button(page, 'Allow').click();
  await expect(inside(page)).toBeVisible();
  await enter(page);
  await expect(inside(page)).toBeVisible();

  await page.context().clearCookies();
  await ask(page, info, await newUser(info));
  await remember(page).uncheck();
  await button(page, 'Allow').click();
  await expect(inside(page)).toBeVisible();
  await enter(page);
  await atConsent(page, info);
  await expect(button(page, 'Allow')).toBeVisible();
});

test('a request whose answer was remembered since is accepted without a question', async ({
  page,
  context,
}, info) => {
  await ask(page, info, await newUser(info));
  const second = await context.newPage();
  await enter(second);
  await atConsent(second, info);
  const waiting = second.url();
  await button(page, 'Allow').click();
  await expect(inside(page)).toBeVisible();

  await second.goto(waiting);
  await expect(inside(second)).toBeVisible();
});

test('a Session that ended since the page was opened grants nothing', async ({ page }, info) => {
  const user = await newUser(info);
  await ask(page, info, user);
  const address = page.url();
  await (await sessionsOf(api(), env('E2E_CONSENT_SECRET_KEY'), user.id)).endAll();
  await button(page, 'Allow').click();

  await expect(lead(page)).toHaveText('You are not signed in here');
  await expect(alert(page)).toHaveText('Sign in first, then start again from Board');
  await expect(page.getByRole('button')).toHaveCount(0);
  expect(page.url()).toBe(address);
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('a Session of somebody else shows nothing and grants nothing', async ({
  page,
  context,
}, info) => {
  const user = await userWithPhone(info);
  await ask(page, info, user, { scope: 'openid email phone' });
  const address = page.url();
  // Another person signs in here, in the browser that the first asked from.
  await context.clearCookies({ name: sessionCookie });
  const second = await context.newPage();
  await second.goto(`${site()}/flows/login`);
  await signIn(second, info, await newUser(info));
  await expect(second.getByRole('heading', { name: 'Your account' })).toBeVisible();

  await button(page, 'Allow').click();
  await expect(lead(page)).toHaveText('You are signed in with another account');
  await expect(alert(page)).toHaveText(
    'This request is for a different account. Start again from Board',
  );
  await expect(page.getByRole('button')).toHaveCount(0);
  const html = await (await page.request.get(address)).text();
  expect(html).not.toContain(user.email);
  expect(html).not.toContain(user.phone);
});

test('the Session token is nowhere in the page', async ({ page, context }, info) => {
  await ask(page, info, await newUser(info));
  const { value } = (await context.cookies()).find(({ name }) => name === sessionCookie)!;
  const response = await page.reload();
  expect(value.length).toBeGreaterThan(20);
  expect(await response!.text()).not.toContain(value);
  expect(response!.headers()['cache-control']).toContain('no-store');
});

/** What the form of the page holds, as the server writes it for a browser with no script. */
async function formOf(page: Page, address: string) {
  const html = await (await page.request.get(address)).text();
  const reader = await page.context().newPage();
  // Nothing of it is loaded or run: it is only read.
  await reader.route('**', (route) => route.abort());
  await reader.setContent(/<form[\s\S]*?<\/form>/.exec(html)![0]);
  const fields = await reader.locator('input[type=hidden]').evaluateAll((inputs) =>
    inputs.map((input) => {
      const { name, value } = input as HTMLInputElement;
      return [name, value] as const;
    }),
  );
  await reader.close();
  return Object.fromEntries(fields);
}

test('a consent posted from another site, or from nobody knows where, grants nothing', async ({
  page,
}, info) => {
  await ask(page, info, await newUser(info));
  const address = page.url();
  const fields = await formOf(page, address);
  const post = (headers: Record<string, string>) =>
    page.request.post(address, {
      headers,
      multipart: { ...fields, answer: 'accept', remember: 'on' },
      maxRedirects: 0,
    });

  // With no `Origin`, which Next.js lets through: the page's own check has to refuse it.
  expect((await post({})).status()).toBe(200);
  expect((await post({ 'Sec-Fetch-Site': 'cross-site' })).status()).toBe(200);
  expect((await post({ Origin: 'null' })).ok()).toBe(false);
  // A form of another site that holds all that the page's own does.
  await page.goto(app());
  await page.setContent(
    `<form method="post" enctype="multipart/form-data" action="${address}">` +
      Object.keys(fields)
        .map((name) => `<input type="hidden" name="${name}">`)
        .join('') +
      '<button name="answer" value="accept">Press</button></form>',
  );
  await page.locator('input').evaluateAll((inputs, values) => {
    inputs.forEach((input, at) => ((input as HTMLInputElement).value = values[at]!));
  }, Object.values(fields));
  const answer = page.waitForResponse((response) => response.request().method() === 'POST');
  await button(page, 'Press').click();
  expect((await answer).ok()).toBe(false);

  // Nothing was granted: the request still waits, and the same post from here answers it.
  const answered = await post({ 'Sec-Fetch-Site': 'same-origin' });
  expect(answered.status()).toBe(303);
  expect(answered.headers()['location']).toContain(`${api()}/v1/`);
});

test('a frame of another site shows nothing to press', async ({ page }, info) => {
  await ask(page, info, await newUser(info));
  const address = page.url();
  await page.goto(app());
  await page.setContent(`<iframe src="${address}" width="600" height="600"></iframe>`);
  const frame = page.frameLocator('iframe');

  await expect(frame.locator('.ae-lead')).toHaveText('You are not signed in here');
  await expect(frame.getByRole('button')).toHaveCount(0);
});

test('a request that was answered already, and one that is unknown, say so', async ({
  page,
  context,
}, info) => {
  await ask(page, info, await newUser(info));
  const second = await context.newPage();
  await second.goto(page.url());
  await hydrated(second, info);
  await button(page, 'Do not allow').click();
  await refused(page);

  const over = 'This request to use your account has expired or was already used';
  await button(second, 'Allow').click();
  await expect(alert(second)).toHaveText(over);
  await expect(second.getByRole('button')).toHaveCount(0);
  await expect(second.getByRole('link', { name: 'Go to Tea House' })).toBeVisible();

  for (const challenge of ['occ_unknown', '..', 'occ_a&consent_challenge=occ_b']) {
    await page.goto(`${site()}/flows/consent?consent_challenge=${challenge}`);
    await expect(alert(page)).toHaveText(over);
  }
});

test('an auth-engine that cannot be reached is told, and keeps the choice', async ({
  page,
}, info) => {
  await ask(page, info, await newUser(info));
  const challenge = new URL(page.url()).searchParams.get('consent_challenge')!;
  const gate = (what: string) =>
    page.request.post(`${env('E2E_SIGN_OUT_GATE_URL')}/__gate?${what}=${challenge}`);
  const unreachable = 'We cannot reach the sign-in service. Try again in a moment';

  await remember(page).uncheck();
  await gate('deny');
  // The gate is by the last part of a path: it stops the read that the press begins with.
  await button(page, 'Allow').click();
  if (hasScript(info)) {
    await expect(alert(page)).toHaveText(unreachable);
    await expect(remember(page)).not.toBeChecked();
  } else {
    // The page that a browser with no script loads after the press cannot read the request.
    await expect(lead(page)).toHaveText('We could not read what the application asks for');
    await expect(alert(page)).toHaveText(unreachable);
  }

  await gate('allow');
  if (!hasScript(info)) await page.getByRole('link', { name: 'Try again' }).click();
  await hydrated(page, info);
  if (!hasScript(info)) await remember(page).uncheck();
  await button(page, 'Allow').click();
  await expect(inside(page)).toBeVisible();
  // It was not remembered.
  await enter(page);
  await atConsent(page, info);
});

test('pages that `allowed_urls` do not list grant nothing', async ({ page }, info) => {
  const user = await newUser(info, 'E2E_CONSENT_UNLISTED_SECRET_KEY');
  await ask(page, info, user, { client: 'Unlisted', scope: 'openid' });
  await remember(page).uncheck();
  await button(page, 'Allow').click();

  await expect(alert(page)).toHaveText('Giving access is not available');
  await expect(page).toHaveURL(/\/flows\/consent\?/);
  // Still as the person left it, so that another press does not remember what was declined.
  await expect(remember(page)).not.toBeChecked();
});

test('the page is in the language of the Tenant or of the application', async ({ page }, info) => {
  const user = await newUser(info);
  await enter(page, { ui_locales: 'th' });
  await expect(lead(page)).toHaveText('เพื่อไปต่อที่Board');
  await expect(button(page, 'ยกเลิก')).toBeVisible();
  await hydrated(page, info);
  await page.getByLabel('อีเมล').fill(user.email);
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
  await button(page, 'เข้าสู่ระบบ').click();
  await atConsent(page, info);
  // A consent request says no language: that of this Tenant is English.
  await expect(heading(page)).toHaveText('Board wants to use your account');
});

test('Cancel stands on every step of a sign-in that has it', async ({ page }, info) => {
  const user = await newUser(info);
  const cancel = async () => {
    await hydrated(page, info);
    await button(page, 'Cancel').click();
    await refused(page);
    await page.context().clearCookies();
  };

  // The first step.
  await enter(page);
  await cancel();

  // A code: asked for, and then typed.
  const askCode = async () => {
    await enter(page, { login_hint: user.email });
    await hydrated(page, info);
    await page.getByRole('link', { name: 'Get a code by email instead' }).click();
    await expect(lead(page)).toHaveText('to continue to Board');
  };
  await askCode();
  await cancel();
  await askCode();
  await hydrated(page, info);
  await page.getByLabel('Email').fill(user.email);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');
  await cancel();

  // A forgotten password: the address, and the link that was sent.
  const forgot = async () => {
    await enter(page);
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(heading(page)).toHaveText('Forgot your password');
  };
  await forgot();
  await cancel();
  await forgot();
  await hydrated(page, info);
  await page.getByLabel('Email').fill(user.email);
  await page.locator('.ae-submit').click();
  await expect(page.locator('.ae-countdown')).toBeVisible();
  await cancel();

  // Where the link of the email leads: the password to choose. An address is sent one link in
  // five minutes, so this is of another User.
  const invited = await newUser(info);
  await forgot();
  await hydrated(page, info);
  await page.getByLabel('Email').fill(invited.email);
  await page.locator('.ae-submit').click();
  await expect(page.locator('.ae-countdown')).toBeVisible();
  await page.goto((await message(invited.email)).link!);
  await expect(heading(page)).toHaveText('Set a new password');
  await cancel();
});

test('Cancel stands at the link of an email too', async ({ page }, info) => {
  const user = await newUser(info);
  await enter(page);
  await hydrated(page, info);
  await page.getByRole('link', { name: 'Get a code by email instead' }).click();
  await expect(heading(page)).toHaveText('Get a code by email');
  await hydrated(page, info);
  await page.getByLabel('Email').fill(user.email);
  await button(page, 'Send code').click();
  await expect(heading(page)).toHaveText('Enter the 6-digit code');

  await page.goto((await message(user.email)).link!);
  await expect(page).toHaveURL(/\/flows\/login\?flow=flw_/);
  await hydrated(page, info);
  await button(page, 'Cancel').click();
  await refused(page);
});

const kept = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('ae-')));
const codeField = (page: Page) => page.getByLabel('6-digit code');

async function screen(page: Page, info: TestInfo, name: string) {
  await expect(heading(page)).toHaveText(name);
  await hydrated(page, info);
}

/**
 * Through the steps of an account that has to add a Second Factor and a phone number, as far as
 * the code that was sent to the number. "Cancel" stands on each step that auth-engine lists it on.
 */
async function toNumberCode(page: Page, info: TestInfo) {
  const user = await newUser(info, 'E2E_CONSENT_SECOND_SECRET_KEY');
  await enter(page, { client: 'Club' });
  await signIn(page, info, user);

  await screen(page, info, 'Add an authenticator app');
  await expect(button(page, 'Cancel')).toBeVisible();
  const secret = (await page.locator('.ae-secret').textContent())!;
  await codeField(page).fill(totp(secret));
  await button(page, 'Confirm').click();

  // The Recovery Codes come before the consent page, and are not to be left behind.
  await screen(page, info, 'Keep your recovery codes');
  await expect(button(page, 'Cancel')).toHaveCount(0);
  await page.getByLabel('I have saved these codes').check();
  await button(page, 'Continue').click();

  await screen(page, info, 'Add a phone number');
  await expect(button(page, 'Cancel')).toBeVisible();
  // As it is written in the country, which a script rewrites before it is sent.
  const phone = newPhone();
  const written = hasScript(info) ? phone.replace('+66', '0') : phone;
  await page.getByLabel('Phone number').fill(written);
  await button(page, 'Send code').click();

  await screen(page, info, 'Enter the 6-digit code');
  await expect(button(page, 'Cancel')).toBeVisible();
  return { user, secret, phone };
}

test('after the second step, a sign-in for an application goes on to consent, or is cancelled', async ({
  page,
}, info) => {
  const { user, secret, phone } = await toNumberCode(page, info);
  await codeField(page).fill((await message(phone)).code!);
  await button(page, 'Confirm').click();
  await atConsent(page, info);
  await expect(heading(page)).toHaveText('Club wants to use your account');

  // The same person again, who has a Second Factor now.
  const again = async () => {
    await page.context().clearCookies();
    await enter(page, { client: 'Club' });
    await signIn(page, info, user);
    await screen(page, info, 'Confirm it is you');
  };
  await again();
  await button(page, 'Cancel').click();
  await refused(page);

  await again();
  // The app gives one code once: that of the next thirty seconds.
  await codeField(page).fill(totp(secret, 1));
  await button(page, 'Confirm').click();
  await atConsent(page, info);
  await expect(heading(page)).toHaveText('Club wants to use your account');
});

test('a sign-in that is cancelled leaves nothing of a phone number in the tab', async ({
  page,
}, info) => {
  await toNumberCode(page, info);
  // Kept by a script, so that the field can give the number back as it was written.
  if (hasScript(info)) expect(await kept(page)).not.toEqual([]);
  await button(page, 'Cancel').click();
  await refused(page);

  // The tab's storage is per origin, so it is read back at that of the pages.
  await page.goto(`${env('E2E_CONSENT_SECOND_URL')}/flows/error`);
  expect(await kept(page)).toEqual([]);
});

test('a person signs in to an application that uses Auth.js', async ({ page }, info) => {
  const user = await newUser(info);
  const application = env('E2E_CONSENT_AUTHJS_URL');
  await page.goto(application);
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Sign in with Tea House' }).click();

  await expect(lead(page)).toHaveText('to continue to Authjs');
  await signIn(page, info, user);
  await atConsent(page, info);
  await expect(heading(page)).toHaveText('Authjs wants to use your account');
  await button(page, 'Allow').click();

  await expect(page.getByRole('heading', { name: 'Signed in' })).toBeVisible();
  await expect(page).toHaveURL(`${application}/`);
  await expect(page.locator('#email')).toHaveText(user.email);
  await expect(page.locator('#id')).toHaveText(user.id);
});

test('the keyboard alone answers', async ({ page }, info) => {
  await ask(page, info, await newUser(info));
  await page.keyboard.press('Tab');
  await expect(remember(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(remember(page)).not.toBeChecked();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Allow')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Do not allow')).toBeFocused();
  await page.keyboard.press('Enter');
  await refused(page);
});

test.describe('with a script', () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false);

  // axe is a script, and the page without one has the same elements.
  for (const theme of ['light', 'dark']) {
    test(`the screens pass the accessibility check in ${theme}`, async ({ page }, info) => {
      const check = async () => {
        await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
        const found = await new AxeBuilder({ page })
          .options(targetSize)
          .include('.ae-root')
          .analyze();
        expect(found.violations).toEqual([]);
      };
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme as 'light' | 'dark' });
      await enter(page);
      await hydrated(page, info);
      await check();
      await signIn(page, info, await newUser(info));
      await atConsent(page, info);
      await check();
      await page.goto(`${site()}/flows/consent?consent_challenge=occ_unknown`);
      await check();
    });
  }
});
