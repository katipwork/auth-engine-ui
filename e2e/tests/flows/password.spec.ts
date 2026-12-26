// A forgotten password and an invitation through Browser Flows, with a script and without one.
import { randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { sessionsOf } from '../../stack/tenants.js';
import { alert, env, message, targetSize, wrongCredentials } from '../support.js';
import { expectLogged, hasScript, password, submit, submitButton, test } from './support.js';

const origin = () => env('E2E_PASSWORD_FLOWS_URL');
const chosen = 'a password chosen anew';
const resetDone =
  'Your password is set and every device is signed out. Sign in with the new password';
const invitationDone = 'Your password is set. Sign in with it';
const over = 'This page has expired. Start again';
const linkLimit = 'A link is sent to an address at most once every 5 minutes';
const invitationOver = 'It may have run out or been used. Ask whoever sent it to send another';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const notice = (page: Page) => page.locator('.ae-notice');
const newPassword = (page: Page, label = 'New password') => page.getByLabel(label, { exact: true });

/** A User of a test's own, made as the backend of the Tenant would. */
async function user(body: object = { password }, secretKey = 'E2E_PASSWORD_FLOWS_SECRET_KEY') {
  const email = `flow-${randomBytes(6).toString('hex')}@example.com`;
  const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env(secretKey),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, ...body }),
  });
  expect(response.status).toBe(201);
  return { email, id: ((await response.json()) as { id: string }).id };
}

const sessions = async (id: string) =>
  (await sessionsOf(env('E2E_AUTH_ENGINE_URL'), env('E2E_PASSWORD_FLOWS_SECRET_KEY'), id)).count;

const linkTo = async (email: string) => (await message(email)).link!;

/** A link of the shape of this one, with a token that nobody was sent. */
const unknown = (address: string) =>
  address.replace(
    /prt_(.{8})/,
    (_, start: string) => `prt_${start === 'AAAAAAAA' ? 'B' : 'A'}AAAAAAA`,
  );

/** Waits for the script, where there is one, to have taken over a field for a password. */
async function scripted(page: Page, info: TestInfo) {
  if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
}

async function begin(page: Page) {
  await page.goto(`${origin()}/forgot-password`);
  await expect(page).toHaveURL(/\/forgot-password\?flow=flw_/);
}

async function ask(page: Page, email: string) {
  await begin(page);
  await page.getByLabel('Email').fill(email);
  await button(page, 'Send link').click();
  await expect(heading(page, 'Check your email')).toBeVisible();
}

async function open(page: Page, info: TestInfo, address: string) {
  await page.goto(address);
  await expect(page).toHaveURL(/\/(forgot-password|invitation)\?flow=flw_/);
  await scripted(page, info);
}

async function save(page: Page, secret: string, label = 'New password', name = 'Save password') {
  await newPassword(page, label).fill(secret);
  await button(page, name).click();
}

const signedInPage = (page: Page) => expect(page).toHaveURL(/\/login\?flow=flw_/);

test('a forgotten password is replaced, from asking to signing in', async ({
  page,
  browser,
}, info) => {
  const person = await user();
  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto(`${origin()}/login`);
  await submit(elsewhere, person.email);
  await expect(elsewhere).toHaveURL(`${origin()}/account`);
  expect(await sessions(person.id)).toBe(1);

  await page.goto(`${origin()}/login`);
  const forgot = link(page, 'Forgot password?');
  // The address of auth-engine, as the flow gives it.
  await expect(forgot).toHaveAttribute(
    'href',
    `${origin()}/v1/tenants/${env('E2E_PASSWORD_FLOWS_TENANT')}/browser/password-reset?flow=` +
      new URL(page.url()).searchParams.get('flow'),
  );
  await forgot.click();
  await expect(heading(page, 'Forgot your password')).toBeVisible();
  await page.getByLabel('Email').fill(person.email);
  await button(page, 'Send link').click();

  await expect(heading(page, 'Check your email')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText(
    `If an account uses ${person.email}, we sent a link to set a new password. If you cannot find it, look in spam`,
  );
  await expect(page.locator('.ae-countdown')).toHaveText(linkLimit);
  await expect(button(page, 'Send again')).toHaveCount(0);

  await open(page, info, await linkTo(person.email));
  await expect(heading(page, 'Set a new password')).toBeVisible();
  await expect(page.getByText('At least 10 characters')).toBeVisible();
  await expect(newPassword(page)).toHaveAttribute('autocomplete', 'new-password');
  await expect(page.locator('.ae-show')).toHaveCount(hasScript(info) ? 1 : 0);
  expect(await page.content()).not.toContain('prt_');
  if (hasScript(info)) {
    await button(page, 'Show password').click();
    await expect(newPassword(page)).toHaveAttribute('type', 'text');
  }
  await save(page, chosen);

  await signedInPage(page);
  await expect(notice(page)).toHaveText(resetDone);
  await expect(notice(page)).toHaveRole('status');
  await expect(alert(page)).toBeEmpty();
  // Read out when the page has loaded, with and without a script.
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription(resetDone);
  expect(await sessions(person.id)).toBe(0);

  await submit(page, person.email);
  await expect(alert(page)).toHaveText(wrongCredentials);
  await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(
    wrongCredentials,
  );
  await submit(page, person.email, chosen);
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('the person signed in on this browser is signed out by their reset', async ({
  page,
}, info) => {
  const person = await user();
  await page.goto(`${origin()}/login`);
  await submit(page, person.email);
  await expect(page).toHaveURL(`${origin()}/account`);

  await ask(page, person.email);
  await open(page, info, await linkTo(person.email));
  await save(page, chosen);

  await signedInPage(page);
  expect(await sessions(person.id)).toBe(0);
  await page.goto(`${origin()}/account`);
  await signedInPage(page);
});

test('somebody else signed in on this browser stays so', async ({ page }, info) => {
  const [here, other] = [await user(), await user()];
  await page.goto(`${origin()}/login`);
  await submit(page, here.email);
  await expect(page).toHaveURL(`${origin()}/account`);

  await ask(page, other.email);
  await open(page, info, await linkTo(other.email));
  await save(page, chosen);
  await signedInPage(page);

  await page.goto(`${origin()}/account`);
  await expect(page.getByText(`Signed in as ${here.id}`)).toBeVisible();
});

test('an invited person chooses a first password, and signs in with it', async ({ page }, info) => {
  const person = await user({ invite: true });

  await open(page, info, await linkTo(person.email));
  await expect(page).toHaveURL(/\/invitation\?flow=/);
  await expect(heading(page, 'Welcome')).toBeVisible();
  await expect(page.locator('.ae-lead')).toHaveText(
    'An account is ready for you. Set a password to start',
  );
  await expect(page.locator('.ae-root')).not.toContainText(/new|again|forgot/i);
  await save(page, chosen, 'Password', 'Set password');

  await signedInPage(page);
  await expect(notice(page)).toHaveText(invitationDone);
  await expect(page.locator('.ae-root')).not.toContainText(/new password|every device/i);
  await submit(page, person.email, chosen);
  await expect(page).toHaveURL(`${origin()}/account`);
});

test('an address without an account is answered as one with', async ({ page }) => {
  const person = await user();
  const screen = async (email: string) => {
    await ask(page, email);
    await expect(alert(page)).toBeEmpty();
    return (await page.locator('.ae-card').innerText()).replace(email, 'the address');
  };

  expect(await screen(`nobody-${randomBytes(6).toString('hex')}@example.com`)).toBe(
    await screen(person.email),
  );
});

test('another email can be used after asking', async ({ page }) => {
  await ask(page, 'first@example.com');
  await button(page, 'Use another email').click();

  await expect(heading(page, 'Forgot your password')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('first@example.com');
  await link(page, 'Back to sign in').click();
  await expect(submitButton(page)).toBeVisible();
});

test('a password that is refused is said, and the link works for another', async ({
  page,
}, info) => {
  const person = await user();
  await ask(page, person.email);
  await open(page, info, await linkTo(person.email));
  const refusal = 'Use at least 10 characters';

  if (hasScript(info)) {
    await save(page, 'too short');
    await expect(newPassword(page)).toHaveAccessibleDescription(new RegExp(refusal));
    // Past the script, so that it is auth-engine that refuses.
    await page.locator('form').evaluate((form: HTMLFormElement) => form.submit());
    await page.waitForLoadState();
    await scripted(page, info);
  } else {
    await save(page, 'too short');
  }

  await expect(page.locator('.ae-field-error')).toHaveText(refusal);
  await expect(newPassword(page)).toBeFocused();
  await expect(newPassword(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(newPassword(page)).toHaveAccessibleDescription(`At least 10 characters ${refusal}`);
  await expect(alert(page)).toBeEmpty();

  await save(page, chosen);
  await expect(notice(page)).toHaveText(resetDone);
});

test('what auth-engine says of the address stands under its field', async ({ page }) => {
  await begin(page);
  // A form that does not send the field, which no person can make by typing.
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    form.querySelector('[type=email]')!.setAttribute('name', 'other');
    form.submit();
  });

  const email = page.getByLabel('Email');
  await expect(email).toHaveAccessibleDescription('Enter a full email, such as ada@example.com');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toBeFocused();
  await expect(alert(page)).toBeEmpty();
});

for (const [which, spoil] of [
  ['used', (address: string) => address],
  ['unknown', unknown],
] as const) {
  test(`the ${which} link of a reset ends where another is asked for`, async ({ page }, info) => {
    const person = await user();
    await ask(page, person.email);
    const address = await linkTo(person.email);
    if (which === 'used') {
      await open(page, info, address);
      await save(page, chosen);
      await expect(notice(page)).toHaveText(resetDone);
    }

    await open(page, info, spoil(address));
    await save(page, 'yet another password');

    await expect(heading(page, 'This link no longer works')).toBeFocused();
    await expect(page.locator('input:not([type=hidden])')).toHaveCount(0);
    await button(page, 'Ask for a new link').click();
    await expect(heading(page, 'Forgot your password')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test(`the ${which} link of an invitation says whom to ask`, async ({ page }, info) => {
    const person = await user({ invite: true });
    const address = await linkTo(person.email);
    if (which === 'used') {
      await open(page, info, address);
      await save(page, chosen, 'Password', 'Set password');
      await expect(notice(page)).toHaveText(invitationDone);
    }

    await open(page, info, spoil(address));
    await save(page, chosen, 'Password', 'Set password');

    await expect(heading(page, 'This link no longer works')).toBeFocused();
    await expect(page.locator('.ae-lead')).toHaveText(invitationOver);
    await expect(page.locator('form')).toHaveCount(0);
    await expect(page.locator('.ae-root')).not.toContainText(/new|again|forgot/i);
    await link(page, 'Back to sign in').click();
    await expect(submitButton(page)).toBeVisible();
  });
}

test('a flow that changed its kind is drawn as what it is now', async ({ page, context }, info) => {
  const person = await user();
  await ask(page, person.email);
  await open(page, info, await linkTo(person.email));
  const other = await context.newPage();
  await other.goto(page.url());
  await scripted(other, info);
  await save(page, chosen);
  await expect(notice(page)).toHaveText(resetDone);

  // A reload of the page that still shows the field.
  await other.reload();

  await expect(other).toHaveURL(/\/forgot-password\?flow=/);
  await expect(notice(other)).toHaveText(resetDone);
  await submit(other, person.email, chosen);
  await expect(other).toHaveURL(`${origin()}/account`);
});

test('each page draws the flow that it is given, whichever it is', async ({ page }) => {
  await begin(page);
  const reset = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${origin()}/login?flow=${reset}`);
  await expect(heading(page, 'Forgot your password')).toBeVisible();

  await page.goto(`${origin()}/login`);
  const signIn = new URL(page.url()).searchParams.get('flow')!;
  await page.goto(`${origin()}/invitation?flow=${signIn}`);
  await expect(submitButton(page)).toBeVisible();
});

test('the page of an invitation has nothing to begin', async ({ page }) => {
  await page.goto(`${origin()}/invitation`);

  await expect(page).toHaveURL(`${origin()}/invitation`);
  await expect(heading(page, 'This link does not work')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText('Open the link in your email');
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('.ae-root')).not.toContainText(/new|again|forgot/i);
});

test('a flow that is over says so on both pages', async ({ page }) => {
  await page.goto(`${origin()}/forgot-password?flow=flw_unknown`);
  await expect(alert(page)).toHaveText(over);
  await link(page, 'Start again').click();
  await expect(page.getByLabel('Email')).toBeVisible();

  await page.goto(`${origin()}/invitation?flow=flw_unknown`);
  await expect(heading(page, 'This link does not work')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText('Open the link in your email');
  await expect(alert(page)).toHaveCount(0);
  await expect(link(page, 'Back to sign in')).toBeVisible();
});

test('an invitation that cannot be read is not said to be broken', async ({ page }) => {
  await page.goto(`${env('E2E_FLOWS_UNREACHABLE_URL')}/invitation?flow=flw_x`);

  await expect(alert(page)).toHaveText(
    'We cannot reach the sign-in service. Try again in a moment',
  );
  await expect(heading(page, 'Welcome')).toBeVisible();
  await expect(link(page, 'Try again')).toBeVisible();
});

test('a form of an earlier step, sent again, says nothing went wrong', async ({
  page,
  context,
}) => {
  await begin(page);
  const other = await context.newPage();
  await other.goto(page.url());
  const email = `twice-${randomBytes(6).toString('hex')}@example.com`;
  for (const tab of [page, other]) {
    await tab.getByLabel('Email').fill(email);
    await button(tab, 'Send link').click();
    await expect(heading(tab, 'Check your email')).toBeVisible();
  }
  await expect(alert(other)).toBeEmpty();

  // And the way back, sent twice.
  await button(page, 'Use another email').click();
  await button(other, 'Use another email').click();
  await expect(heading(other, 'Forgot your password')).toBeVisible();
  await expect(alert(other)).toBeEmpty();
});

test('a Tenant that takes no email addresses has nothing to send', async ({ page }) => {
  const at = env('E2E_PASSWORD_FLOWS_CLOSED_URL');
  const tenant = env('E2E_PASSWORD_FLOWS_CLOSED_TENANT');
  await page.goto(`${at}/v1/tenants/${tenant}/browser/password-reset`);

  await expect(heading(page, 'Forgot your password')).toBeFocused();
  await expect(page.locator('.ae-lead')).toHaveText('A password cannot be reset by email here');
  await expect(page.locator('form')).toHaveCount(0);
  await link(page, 'Back to sign in').click();
  await expect(page).toHaveURL(/\/login\?flow=/);
});

test('a Tenant that cannot send is said so, and the log names why', async ({ page }) => {
  await page.goto(`${env('E2E_FLOWS_LOCAL_URL')}/forgot-password`);
  await page.getByLabel('Email').fill('ada@example.com');
  await button(page, 'Send link').click();

  await expect(alert(page)).toHaveText('We cannot send a link right now');
  await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
  await expect(page.getByLabel('Email')).toBeFocused();
  await expectLogged('local', 'was answered with "smtp_sender_not_configured"');
});

test('the language of the link that began the flow is that of the page', async ({ page }) => {
  const tenant = env('E2E_PASSWORD_FLOWS_TENANT');
  await page.goto(`${origin()}/v1/tenants/${tenant}/browser/password-reset?language=th`);

  await expect(page.locator('.ae-root')).toHaveAttribute('lang', 'th');
  await expect(button(page, 'ส่งลิงก์')).toBeVisible();
});

test('the keyboard alone goes the whole way', async ({ page }, info) => {
  const person = await user();
  await page.goto(`${origin()}/login`);
  if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(link(page, 'Forgot password?')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Send link')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(person.email);
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Check your email')).toBeFocused();

  await open(page, info, await linkTo(person.email));
  await page.keyboard.press('Tab');
  await expect(newPassword(page)).toBeFocused();
  await page.keyboard.type(chosen);
  await page.keyboard.press('Enter');

  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(person.email);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.type(chosen);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${origin()}/account`);
});

test.describe('with a script', () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false);

  // axe is a script, and the page without one has the same elements.
  for (const theme of ['light', 'dark']) {
    test(`the screens pass the accessibility check in ${theme}`, async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme as 'light' | 'dark' });
      await page.setViewportSize({ width: 320, height: 640 });
      const check = async () => {
        await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
        const { violations } = await new AxeBuilder({ page })
          .options(targetSize)
          .include('.ae-root')
          .analyze();
        expect(violations).toEqual([]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      };
      const person = await user();

      await begin(page);
      await check();
      await ask(page, person.email);
      await check();
      const address = await linkTo(person.email);
      await open(page, info, address);
      await save(page, 'short');
      await check();
      await save(page, chosen);
      await expect(notice(page)).toHaveText(resetDone);
      await check();
      await open(page, info, address);
      await save(page, chosen);
      await expect(heading(page, 'This link no longer works')).toBeVisible();
      await check();
      await page.goto(`${origin()}/invitation`);
      await check();
    });
  }
});

test('in development, the link of a reset opens with a rewrite and no proxy', async ({
  page,
}, info) => {
  // `next dev` compiles a page when it is first asked for.
  test.slow();
  const developed = env('E2E_PASSWORD_FLOWS_DEV_URL');
  const person = await user(undefined, 'E2E_PASSWORD_FLOWS_DEV_SECRET_KEY');

  await page.goto(`${developed}/forgot-password`);
  await expect(page).toHaveURL(/\/forgot-password\?flow=flw_/);
  await page.getByLabel('Email').fill(person.email);
  await button(page, 'Send link').click();
  await expect(heading(page, 'Check your email')).toBeVisible();

  const emailed = await linkTo(person.email);
  expect(new URL(emailed).origin).toBe(developed);
  await open(page, info, emailed);
  await save(page, chosen);
  await signedInPage(page);
  await expect(notice(page)).toHaveText(resetDone);
  await submit(page, person.email, chosen);
  await expect(page).toHaveURL(`${developed}/account`);
});
