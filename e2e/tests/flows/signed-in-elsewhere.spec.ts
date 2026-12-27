// Two tabs of one browser, each with a flow of its own, and a sign-in in one of them: the other
// is sent on when its page is loaded again, by `signed_in_url` of its flow. Against a released
// auth-engine, with a script and without one. A tab is sent on only by a Session that is newer
// than its flow, so the tabs that are to be sent on are opened before the sign-in.
//
// auth-engine sends a tab on from 0.5.1 on. Against 0.5.0 those tests are skipped, and the form
// is held to stay.
import { expect, type Page, type TestInfo } from '@playwright/test';
import { sessionsOf } from '../../stack/tenants.js';
import { newUser } from '../second-factor.js';
import { env, message, needsSecondTab, sendsOnASecondTab } from '../support.js';
import { begin, hydrated, password, ready, submit, submitButton, test } from './support.js';

const sessionCookie = '__Host-auth_engine_session';
const session = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === sessionCookie)?.value;

// The Tenant of the tests of signing up: it has every way, and allows a second address to return
// to, by which a tab is told from the other.
const tenant = 'FLOW_SIGNUP_SIGNUP';
const site = () => env(`E2E_${tenant}_URL`);
const cart = () => `${site()}/account?from=cart`;

/** Opens a page of a flow that returns to the cart. */
async function openForCart(page: Page, what: 'sign-in' | 'sign-up') {
  const query = new URLSearchParams({ return_to: cart() });
  await page.goto(`${site()}/v1/tenants/${env(`E2E_${tenant}_TENANT`)}/browser/${what}?${query}`);
  await expect(page).toHaveURL(/\?flow=flw_/);
}

async function signInInAnotherTab(page: Page, info: TestInfo, email: string, origin = site()) {
  await begin(page, info, origin);
  await submit(page, email);
  await expect(page).toHaveURL(`${origin}/account`);
}

/** Loads the tab again, and holds that its page drew nothing before it sent the browser on. */
async function reloadAndBeSentOn(page: Page) {
  const before = await session(page);
  let request = (await page.reload())!.request();
  while (request.redirectedFrom()) request = request.redirectedFrom()!;
  expect((await request.response())!.status()).toBe(307);
  // By the Session that there is, and no new one.
  expect(await session(page)).toBe(before);
}

for (const what of ['sign-in', 'sign-up'] as const) {
  test(`with 0.5.0 a tab at the ${what} page keeps its form`, async ({ page, context }, info) => {
    test.skip(sendsOnASecondTab(), 'auth-engine 0.5.0 only');
    const { email } = await newUser(tenant);
    const other = await context.newPage();
    await openForCart(other, what);
    await expect(other.getByLabel('Email')).toBeVisible();
    await signInInAnotherTab(page, info, email);

    const answer = await other.reload();

    expect(answer!.status()).toBe(200);
    await expect(other).toHaveURL(/\?flow=flw_/);
    await expect(other.getByLabel('Email')).toBeVisible();
  });

  test(`a tab at the ${what} page goes on to where it was going`, async ({
    page,
    context,
  }, info) => {
    test.skip(!sendsOnASecondTab(), needsSecondTab);
    const { email } = await newUser(tenant);
    const other = await context.newPage();
    await openForCart(other, what);
    await expect(other.getByLabel('Email')).toBeVisible();
    await signInInAnotherTab(page, info, email);

    await reloadAndBeSentOn(other);

    await expect(other).toHaveURL(cart());
    await expect(other.getByRole('heading', { name: 'Your account' })).toBeVisible();
  });
}

test('a tab that waits for a code to sign in goes on', async ({ page, context }, info) => {
  test.skip(!sendsOnASecondTab(), needsSecondTab);
  const { email } = await newUser(tenant);
  const other = await context.newPage();
  await openForCart(other, 'sign-in');
  await other.getByRole('link', { name: 'Get a code by email instead' }).click();
  await expect(other.getByRole('button', { name: 'Send code' })).toBeVisible();
  await other.getByLabel('Email').fill(email);
  await other.getByRole('button', { name: 'Send code' }).click();
  await expect(other.getByLabel('6-digit code')).toBeVisible();
  await signInInAnotherTab(page, info, email);

  await reloadAndBeSentOn(other);

  await expect(other).toHaveURL(cart());
});

test('a tab that waits for a code to sign up goes on', async ({ page, context }, info) => {
  test.skip(!sendsOnASecondTab(), needsSecondTab);
  const { email } = await newUser(tenant);
  const newcomer = `new-${email}`;
  const other = await context.newPage();
  await openForCart(other, 'sign-up');
  await other.getByLabel('Email').fill(newcomer);
  await other.getByLabel('Password', { exact: true }).fill(password);
  await other.getByRole('button', { name: 'Create account' }).click();
  await expect(other.getByLabel('6-digit code')).toBeVisible();
  // The code is not typed: the person signs in with the account that they had.
  expect((await message(newcomer)).code).toBeDefined();
  await signInInAnotherTab(page, info, email);

  await reloadAndBeSentOn(other);

  await expect(other).toHaveURL(cart());
});

// Where auth-engine is on another port, the address is the one that a browser reaches.
test('a tab goes on where auth-engine is on another port', async ({ page, context }, info) => {
  test.skip(!sendsOnASecondTab(), needsSecondTab);
  const origin = env('E2E_FLOWS_LOCAL_URL');
  const email = `ada-${info.project.name}@example.com`;
  const other = await context.newPage();
  await begin(other, info, origin);
  await signInInAnotherTab(page, info, email, origin);

  await reloadAndBeSentOn(other);

  await expect(other).toHaveURL(`${origin}/account`);
});

test('a Session that has ended meanwhile leads to the form, and to no loop', async ({
  page,
  context,
}, info) => {
  test.skip(!sendsOnASecondTab(), needsSecondTab);
  const { email, id } = await newUser(tenant);
  const other = await context.newPage();
  await openForCart(other, 'sign-in');
  await signInInAnotherTab(page, info, email);
  // Where the tab would be sent, taken while the Session still works.
  const sent = await context.request.get(other.url(), { maxRedirects: 0 });
  expect(sent.status()).toBe(307);
  const signedInUrl = new URL(sent.headers()['location']!, site()).href;
  const [, secretKey] = JSON.parse(env(`E2E_${tenant}_KEYS`)) as [string, string];
  await (await sessionsOf(env('E2E_AUTH_ENGINE_URL'), secretKey, id)).endAll();

  await other.reload();
  await expect(submitButton(other)).toBeVisible();

  // Also one that was on its way there when the Session ended.
  await other.goto(signedInUrl);
  await expect(other).toHaveURL(/\/login\?flow=flw_/);
  await ready(other, info);
  await submit(other, email);
  await expect(other).toHaveURL(cart());
});

// A flow for another application, which ends there.
const application = () => env('E2E_CONSENT_APP_URL');
const inside = (page: Page) => page.getByRole('heading', { name: 'Inside' });
const consentHeading = (page: Page) =>
  page.getByRole('heading', { name: 'Board wants to use your account' });

async function userOfTheApplication() {
  const email = `${Math.random().toString(36).slice(2)}@example.com`;
  const response = await fetch(`${env('E2E_CONSENT_API_URL')}/v1/admin/users`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': env('E2E_CONSENT_SECRET_KEY'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  expect(response.status).toBe(201);
  return email;
}

async function enter(page: Page, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ client: 'Board', scope: 'openid email', ...extra });
  await page.goto(`${application()}/enter?${query}`);
}

async function allow(page: Page, info: TestInfo) {
  await expect(consentHeading(page)).toBeVisible();
  await hydrated(page, info);
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(inside(page)).toBeVisible();
}

test('a tab that signs in for another application goes back to it', async ({
  page,
  context,
}, info) => {
  test.skip(!sendsOnASecondTab(), needsSecondTab);
  const email = await userOfTheApplication();
  const other = await context.newPage();
  await enter(other);
  await expect(submitButton(other)).toBeVisible();
  await signInInAnotherTab(page, info, email, env('E2E_CONSENT_URL'));

  await reloadAndBeSentOn(other);

  await allow(other, info);
});

test('where the application asks to sign in again, the form stays', async ({
  page,
  context,
}, info) => {
  const email = await userOfTheApplication();
  await signInInAnotherTab(page, info, email, env('E2E_CONSENT_URL'));
  const other = await context.newPage();
  await enter(other, { prompt: 'login' });
  await expect(submitButton(other)).toBeVisible();

  await other.reload();

  await expect(submitButton(other)).toBeVisible();
  await ready(other, info);
  await submit(other, email);
  await allow(other, info);
});

// A Session that is newer than the flow and yet too old for what was asked: the page is not the
// one that judges.
test('a sign-in that is too old for the application keeps the form', async ({
  page,
  context,
}, info) => {
  const email = await userOfTheApplication();
  const other = await context.newPage();
  await enter(other, { max_age: '2' });
  await expect(submitButton(other)).toBeVisible();
  await signInInAnotherTab(page, info, email, env('E2E_CONSENT_URL'));
  await page.waitForTimeout(3_000);

  await other.reload();

  await expect(submitButton(other)).toBeVisible();
  await ready(other, info);
  await submit(other, email);
  await allow(other, info);
});
