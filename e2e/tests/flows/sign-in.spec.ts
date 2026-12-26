import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { sessionsOf } from '../../stack/tenants.js';
import { alert, env, expectNoToken, record, targetSize, wrongCredentials } from '../support.js';
import {
  begin,
  expectLogged,
  flowId,
  hasScript,
  password,
  ready,
  submit,
  submitButton,
  test,
  userId,
  userOf,
} from './support.js';

const over = 'This page has expired. Start again';
const sessionCookie = '__Host-auth_engine_session';
const cookieNames = async (page: Page) => (await page.context().cookies()).map(({ name }) => name);

for (const [where, origin, users] of [
  ['one host behind a proxy', 'E2E_FLOWS_URL', 'E2E_FLOWS_USERS'],
  ['localhost with two ports', 'E2E_FLOWS_LOCAL_URL', 'E2E_FLOWS_LOCAL_USERS'],
] as const) {
  test(`on ${where}, a person signs in, is known, and signs out`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const email = userOf('ada', info);
    const received = record(page);
    const answered = page.waitForResponse(/\/login\?flow=/);
    await begin(page, info, env(origin));
    expect((await answered).headers()['cache-control']).toContain('no-store');

    const account = page.waitForResponse(/\/account$/);
    await submit(page, email);

    await expect(page).toHaveURL(`${env(origin)}/account`);
    expect((await account).headers()['cache-control']).toContain('no-store');
    await expect(page.getByText(`Signed in as ${userId(users, email)}`)).toBeVisible();
    const session = (await page.context().cookies()).find(({ name }) => name === sessionCookie);
    expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });
    await expectNoToken(page, await received());
    // Also not in a flow page that somebody signed in loads, which reads their cookies.
    const flowPage = await page.request.get(`${env(origin)}/login?flow=flw_unknown`);
    expect(await flowPage.text()).not.toMatch(/st_[0-9a-f]{16}|session_token/);

    await page.getByRole('button', { name: 'Sign out' }).click();

    // Nobody is signed in, so the page sends the browser to begin again.
    await expect(page).toHaveURL(/\/login\?flow=flw_/);
    await expect(submitButton(page)).toBeVisible();
    expect(await cookieNames(page)).not.toContain(sessionCookie);
    await page.goto(`${env(origin)}/account`);
    await expect(page).toHaveURL(/\/login\?flow=flw_/);
    expect(errors).toEqual([]);
  });
}

test('a server that is no trusted proxy knows who signed in, and signs them out', async ({
  page,
}, info) => {
  const email = userOf('ada', info);
  await begin(page, info, env('E2E_FLOWS_LOCAL_URL'));
  await submit(page, email);
  await expect(page).toHaveURL(`${env('E2E_FLOWS_LOCAL_URL')}/account`);

  // The cookies of localhost are those of every port.
  await page.goto(`${env('E2E_FLOWS_UNTRUSTED_URL')}/account`);
  await expect(
    page.getByText(`Signed in as ${userId('E2E_FLOWS_LOCAL_USERS', email)}`),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  expect(await cookieNames(page)).not.toContain(sessionCookie);
});

test('a Session that was ended elsewhere signs the person out', async ({ page }, info) => {
  const secretKey = env('E2E_FLOWS_SECRET_KEY');
  // A User of this test alone: ending its Sessions is nobody else's concern.
  const email = `ended-${info.project.name}-${Date.now()}@example.com`;
  const created = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: { 'X-Auth-Engine-Key': secretKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const { id } = (await created.json()) as { id: string };
  await begin(page, info);
  await submit(page, email);
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);

  await (await sessionsOf(env('E2E_AUTH_ENGINE_URL'), secretKey, id)).endAll();
  await page.reload();

  await expect(page).toHaveURL(/\/login\?flow=flw_/);
});

test('the address of auth-engine and the key are not in the page', async ({ page }, info) => {
  const received = record(page);
  await begin(page, info);
  const payload = await (await page.request.get(page.url(), { headers: { RSC: '1' } })).text();

  for (const text of [await received(), payload]) {
    expect(text).not.toContain(env('E2E_FLOWS_PUBLISHABLE_KEY'));
    expect(text).not.toContain(new URL(env('E2E_AUTH_ENGINE_URL')).host);
  }
});

test('where no other way is turned on, the page offers none', async ({ page }, info) => {
  await begin(page, info, env('E2E_FLOWS_LOCAL_URL'));

  await expect(page.getByRole('link', { name: /instead$/ })).toHaveCount(0);
});

test('an auth-engine that cannot be reached is not "signed out"', async ({ request }) => {
  // Sent by hand: the browser takes no __Host- cookie that a test writes for http.
  const response = await request.get(`${env('E2E_FLOWS_UNREACHABLE_URL')}/account`, {
    headers: { cookie: `${sessionCookie}=st_1` },
    maxRedirects: 0,
  });

  // The page streams what it reads in a `<Suspense>`, so that the status has gone by then. It is
  // an error all the same, and neither who is signed in nor a way to sign in again.
  expect(response.status()).toBe(200);
  const answer = await response.text();
  // What React writes for a part of a page that failed.
  expect(answer).toContain('$RX("B:0"');
  expect(answer).not.toContain('Signed in as');
  expect(answer).not.toContain('url=/login');
});

test('the form posts to the action of the flow', async ({ page }, info) => {
  await begin(page, info);
  const tenant = `/v1/tenants/${env('E2E_FLOWS_TENANT')}/browser/flows/`;
  await expect(page.locator('form')).toHaveAttribute(
    'action',
    `${env('E2E_FLOWS_URL')}${tenant}${flowId(page)}`,
  );
  await expect(page.locator('form')).toHaveAttribute('method', 'post');
});

test('a wrong password is said, with the address kept', async ({ page }, info) => {
  const email = userOf('wrong', info);
  await begin(page, info);
  await submit(page, email, 'not their password');

  await expect(alert(page)).toHaveText(wrongCredentials);
  await ready(page, info);
  await expect(page.getByLabel('Email')).toHaveValue(email);
  const secret = page.getByLabel('Password', { exact: true });
  await expect(secret).toHaveValue('');
  // Read by a screen reader when the page has loaded again, with and without a script.
  await expect(secret).toBeFocused();
  await expect(secret).toHaveAccessibleDescription(wrongCredentials);

  // An email that has no account is told the same.
  await submit(page, `nobody-${info.project.name}@example.com`, 'not their password');
  await expect(alert(page)).toHaveText(wrongCredentials);
  await ready(page, info);
  await page.getByLabel('Email').fill(email);

  await secret.fill(password);
  await submitButton(page).click();
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
});

test('after several wrong passwords the wait is said', async ({ page }, info) => {
  const email = userOf('wait', info);
  await begin(page, info);
  // Five are free, and the next begins a wait.
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const posted = page.waitForResponse((response) => response.request().method() === 'POST');
    await submit(page, email, 'not their password');
    await posted;
    await page.waitForLoadState();
    await ready(page, info);
  }

  await expect(alert(page)).toContainText('Too many tries. You can try again in');
  await expect(page.getByLabel('Email')).toHaveValue(email);
});

test('a flow that is over says so and links to a new one', async ({ page }, info) => {
  await begin(page, info);
  // Without the cookie of the flow, as when a browser refuses cookies. Nothing sends it on.
  await page.context().clearCookies();
  await page.reload();

  await expect(alert(page)).toHaveText(over);
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveAccessibleDescription(
    new RegExp(over),
  );
  // Read out, and not ringed: there is nothing to operate.
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCSS('outline-style', 'none');
  await page.getByRole('link', { name: 'Start again' }).click();
  await expect(page).toHaveURL(/\/login\?flow=flw_/);
  await expect(submitButton(page)).toBeVisible();
});

test('a form that is posted after its flow is gone ends on the page for errors', async ({
  page,
}, info) => {
  await begin(page, info);
  await page.context().clearCookies();
  await submit(page, userOf('ada', info));

  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/error?error=flow_not_found`);
  await expect(alert(page)).toHaveText(over);
});

for (const query of ['flow=flw_unknown', 'flow=..', 'flow=flw_a&flow=flw_b', 'flow=']) {
  test(`?${query} is no flow`, async ({ page }) => {
    await page.goto(`${env('E2E_FLOWS_URL')}/login?${query}`);
    await expect(alert(page)).toHaveText(over);
  });
}

test('an auth-engine that cannot be reached is said so', async ({ page }) => {
  await page.goto(`${env('E2E_FLOWS_UNREACHABLE_URL')}/login`);

  await expect(alert(page)).toHaveText(
    'We cannot reach the sign-in service. Try again in a moment',
  );
  await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(`${env('E2E_FLOWS_UNREACHABLE_URL')}/login`);
});

test('the address is kept while auth-engine cannot be reached', async ({ page }, info) => {
  const email = userOf('wrong', info);
  await begin(page, info, env('E2E_FLOWS_LOCAL_URL'));
  await submit(page, email, 'not their password');
  await expect(alert(page)).toHaveText(wrongCredentials);
  const id = flowId(page);
  const gate = (query: string) =>
    fetch(`${env('E2E_FLOWS_GATE_URL')}/__gate?${query}`, { method: 'POST' });

  await gate(`deny=${id}`);
  await page.goto(`${env('E2E_FLOWS_GATED_URL')}/login?flow=${id}`);
  await expect(alert(page)).toHaveText(
    'We cannot reach the sign-in service. Try again in a moment',
  );
  await gate(`allow=${id}`);
  await page.getByRole('link', { name: 'Try again' }).click();

  await expect(page.getByLabel('Email')).toHaveValue(email);
});

test('a Tenant without cookie mode is told so, and no browser is sent on', async ({ page }) => {
  await page.goto(`${env('E2E_FLOWS_NO_COOKIE_URL')}/login`);

  await expect(alert(page)).toHaveText('Signing in is not available');
  await expect(page).toHaveURL(`${env('E2E_FLOWS_NO_COOKIE_URL')}/login`);
});

for (const [setup, origin, log] of [
  ['with flows turned off', 'E2E_FLOWS_OFF_URL', 'off'],
  ['with a wrong `tenantId`', 'E2E_FLOWS_WRONG_TENANT_URL', 'wrong-tenant'],
] as const) {
  test(`${setup}, the browser stops at auth-engine and the log says what to check`, async ({
    page,
  }) => {
    const response = await page.goto(`${env(origin)}/login`);

    // One redirect, to auth-engine, which sends the browser nowhere.
    expect(response!.status()).toBe(404);
    expect(await response!.json()).toMatchObject({ error: { code: 'not_found' } });
    await expectLogged(
      log,
      'check that the Tenant’s `browser_flows` is `enabled`, that `tenantId`',
    );
  });
}

test('the form of a second tab signs in no second time', async ({ page, context }, info) => {
  const email = userOf('ada', info);
  await begin(page, info);
  const other = await context.newPage();
  await other.goto(page.url());
  await ready(other, info);
  await submit(page, email);
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
  const session = async () =>
    (await context.cookies()).find(({ name }) => name === sessionCookie)!.value;
  const first = await session();

  // What a second press posts: the form of a flow that has signed in.
  await submit(other, email);

  await expect(other).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
  expect(await session()).toBe(first);
});

test('going back after signing in leaves no dead page', async ({ page }, info) => {
  await begin(page, info);
  await submit(page, userOf('ada', info));
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);

  await page.goBack();

  // The page is asked for again, and its flow is over.
  await expect(alert(page)).toHaveText(over);
  await page.getByRole('link', { name: 'Start again' }).click();
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
});

test('a form posted from another site signs nobody in', async ({ page }, info) => {
  const email = userOf('ada', info);
  await begin(page, info);
  const form = {
    action: (await page.locator('form').getAttribute('action'))!,
    fields: {
      csrf_token: await page.locator('input[name=csrf_token]').inputValue(),
      method: 'password',
      email,
      password,
    },
  };
  const flow = page.url();
  // 127.0.0.1 is another site than localhost, though the same server answers.
  await page.goto(env('E2E_FLOWS_URL').replace('localhost', '127.0.0.1'));
  const inputs = Object.entries(form.fields)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`)
    .join('');
  await page.setContent(
    `<form method="post" action="${form.action}">${inputs}<button>Win a prize</button></form>`,
  );
  await page.getByRole('button', { name: 'Win a prize' }).click();

  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/error?error=flow_not_found`);
  expect(await cookieNames(page)).not.toContain(sessionCookie);
  // The flow of the person is as it was.
  await page.goto(flow);
  await ready(page, info);
  await submit(page, email);
  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
});

test('the language of the link that began the flow is that of the page', async ({ page }) => {
  const tenant = env('E2E_FLOWS_TENANT');
  await page.goto(`${env('E2E_FLOWS_URL')}/v1/tenants/${tenant}/browser/sign-in?language=th`);

  await expect(page.locator('.ae-root')).toHaveAttribute('lang', 'th');
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ' })).toBeVisible();
});

test('the flow works with the keyboard alone', async ({ page }, info) => {
  const email = userOf('keyboard', info);
  await begin(page, info);

  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Tab');
  await page.keyboard.type('wrong');
  await page.keyboard.press('Enter');
  await expect(alert(page)).toHaveText(wrongCredentials);
  await ready(page, info);
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await page.keyboard.type(password);
  if (hasScript(info)) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  }
  await page.keyboard.press('Tab');
  await expect(submitButton(page)).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(`${env('E2E_FLOWS_URL')}/account`);
});

test.describe('with a script', () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false);

  // axe is a script, and the page without one has the same elements.
  for (const theme of ['light', 'dark']) {
    test(`the card passes the accessibility check in ${theme}`, async ({ page }, info) => {
      const violations = async () =>
        (await new AxeBuilder({ page }).options(targetSize).include('.ae-root').analyze())
          .violations;
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme as 'light' | 'dark' });
      await begin(page, info);
      await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'system'));
      expect(await violations()).toEqual([]);

      await submit(page, userOf('wrong', info), 'wrong');
      await expect(alert(page)).toHaveText(wrongCredentials);
      expect(await violations()).toEqual([]);
      await page.context().clearCookies();
      await page.reload();
      expect(await violations()).toEqual([]);
    });
  }

  test('empty fields are said in the words of the page, and nothing is posted', async ({
    page,
  }, info) => {
    await begin(page, info);
    const url = page.url();
    await submitButton(page).click();

    const email = page.getByLabel('Email');
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription('Enter a full email, such as ada@example.com');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(
      'Enter your password',
    );
    await expect(page).toHaveURL(url);
  });

  test('where the page stays after sending, the button works again by itself', async ({
    page,
  }, info) => {
    await page.clock.install();
    await begin(page, info);
    let posts = 0;
    // A navigation that comes to nothing, as one that the person stops.
    await page.route('**/browser/flows/**', (route) => {
      posts += 1;
      return route.fulfill({ status: 204 });
    });
    await submit(page, userOf('ada', info));
    await expect.poll(() => posts).toBe(1);

    await page.clock.fastForward(5_000);
    await expect(submitButton(page)).toHaveAttribute('aria-disabled', 'true');
    await submitButton(page).click({ force: true });
    await page.clock.fastForward(6_000);
    await expect(submitButton(page)).not.toHaveAttribute('aria-disabled');
    // The press made during the wait posted nothing.
    expect(posts).toBe(1);

    await submitButton(page).click();
    await expect.poll(() => posts).toBe(2);
  });

  test('a second press posts nothing, and a page brought back can be sent again', async ({
    page,
  }, info) => {
    await begin(page, info);
    let posts = 0;
    // Answered with nothing to show, so that the page stays as it is while it sends.
    await page.route('**/browser/flows/**', (route) => {
      posts += 1;
      return route.fulfill({ status: 204 });
    });
    await submit(page, userOf('ada', info));
    await expect(submitButton(page)).toHaveAttribute('aria-disabled', 'true');
    await submitButton(page).click({ force: true });
    await page.getByLabel('Password', { exact: true }).press('Enter');
    await expect.poll(() => posts).toBe(1);

    // What a browser says when it brings a page back as it was left.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
    await expect(submitButton(page)).not.toHaveAttribute('aria-disabled');
    await submitButton(page).click();
    await expect.poll(() => posts).toBe(2);
  });
});
