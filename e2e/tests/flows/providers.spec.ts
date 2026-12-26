// Signing in and up with a Sign-in Provider in a Browser Flow, against a released auth-engine and
// a provider of OpenID Connect that the tests have of their own. Every test runs with a script and
// without one. Google and GitHub cannot be stood in for: their buttons and addresses are tried.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { totp } from '../second-factor.js';
import { alert, env, message, notAvailable, targetSize } from '../support.js';
import { expectLogged, hasScript, password, submit } from './support.js';
import { fakeTurnstile, requestsToCloudflare, solve } from './turnstile-fake.js';

type Tenant =
  | 'MAIN'
  | 'WRONG'
  | 'UNLINKED'
  | 'CLOSED'
  | 'CLOSING'
  | 'CLOSING_NO_JS'
  | 'SECOND'
  | 'IDENTIFIER'
  | 'ONLY'
  | 'ORDER'
  | 'GUARDED'
  | 'GUARDED_NO_KEY';

const originOf = (tenant: Tenant) => env(`E2E_PROVIDERS_${tenant}_URL`);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const provider = (page: Page, name = 'LINE') => button(page, `Continue with ${name}`);
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const news = (page: Page) => page.locator('.ae-notice');
const cancelled = 'You did not continue there. Choose how you want to go on';
const linkRequired =
  'This email has an account already. Sign in the way you did before. After that, this way can ' +
  'be linked to your account where the application offers it';
const noAccount = 'There is no account for this, and new accounts are not being taken here';

const someone = () => `${randomBytes(6).toString('hex')}@example.com`;

async function admin(tenant: Tenant, method: string, path: string, body?: object) {
  const [, secretKey] = JSON.parse(env(`E2E_PROVIDERS_${tenant}_KEYS`)) as [string, string];
  const response = await fetch(`${env('E2E_PROVIDERS_API_URL')}/v1/admin${path}`, {
    method,
    headers: { 'X-Auth-Engine-Key': secretKey, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  expect(response.ok, `${path}: ${response.status}`).toBe(true);
  return (await response.json()) as {
    id: string;
    external_identities: { provider: string }[];
  };
}

/** A User who has an account before they come with a provider. */
async function newUser(tenant: Tenant) {
  const email = someone();
  const { id } = await admin(tenant, 'POST', '/users', { email, password });
  return { id, email };
}

/** A form that the script has taken over says for itself what is missing in it. */
async function ready(page: Page, info: TestInfo) {
  if (!hasScript(info)) return;
  await page.waitForFunction(() => {
    const forms = [...document.querySelectorAll('.ae-root form')];
    return forms.every((form) => Object.keys(form).some((key) => key.startsWith('__react')));
  });
}

async function open(page: Page, info: TestInfo, tenant: Tenant, path = 'login') {
  await page.goto(`${originOf(tenant)}/flows/${path}`);
  await expect(page).toHaveURL(new RegExp(`/flows/${path}\\?flow=flw_`));
  await ready(page, info);
}

/** At the provider, as the account of `email`. */
async function atProvider(
  page: Page,
  email: string,
  { verified = true, answer = 'Allow' }: { verified?: boolean; answer?: string } = {},
) {
  await expect(page).toHaveURL(new RegExp(`^${env('E2E_PROVIDERS_ISSUER')}/authorize\\?`));
  await page.getByLabel('Account').fill(email);
  await page.getByLabel('Vouches for the address').setChecked(verified);
  await button(page, answer).click();
}

async function signedIn(page: Page) {
  await expect(heading(page)).toHaveText('Your account');
  return (await page.getByText(/^Signed in as /).textContent())!.split(' ').at(-1)!;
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

test('one form has a button for each provider, above the other ways', async ({ page }, info) => {
  await open(page, info, 'MAIN');

  const form = page.locator('form', { has: page.locator('input[value=provider]') });
  await expect(form).toHaveCount(1);
  // LINE is named in the configuration, and so comes first.
  await expect(form.getByRole('button')).toHaveText([
    'Continue with LINE',
    'Continue with Google',
    'Continue with GitHub',
    'Continue with staff-sso',
  ]);
  for (const name of ['google', 'github', 'line', 'staff-sso']) {
    await expect(form.locator(`button[name=provider][value=${name}]`)).toHaveCount(1);
  }
  await expect(form.locator('svg')).toHaveCount(1);
  await expect(form.locator('.ae-mark-google')).toHaveAttribute('aria-hidden', 'true');
  await expect(form.locator('img')).toHaveAttribute('src', '/logo.svg');
  await expect(page.locator('.ae-or')).toHaveText('or');
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  expect(await top('.ae-providers')).toBeLessThan(await top('.ae-or'));
  expect(await top('.ae-or')).toBeLessThan(await top('input[name=email]'));
  await axe(page, info);
});

test('the buttons have the order of the application, and say in Thai what they do', async ({
  page,
}, info) => {
  // The names that the application gives come first, in its order, then Google and GitHub.
  const order = ['staff-sso', 'LINE', 'Google', 'GitHub'];
  const buttons = page.locator('.ae-providers button');

  await open(page, info, 'ORDER');
  await expect(buttons).toHaveText(order.map((name) => `เข้าสู่ระบบด้วย ${name}`));
  await open(page, info, 'ORDER', 'signup');
  await expect(buttons).toHaveText(order.map((name) => `ดำเนินการต่อด้วย ${name}`));
});

/** The buttons as they stand where everything else is guarded: ready, and with no widget. */
async function unguarded(page: Page) {
  const form = page.locator('form', { has: page.locator('input[value=provider]') });
  await expect(provider(page)).toBeEnabled();
  await expect(form.locator('.ae-turnstile, .ae-needs-script, [name^=cf-]')).toHaveCount(0);
}

for (const path of ['login', 'signup']) {
  test(`a provider waits for no check where all is guarded, at ${path}`, async ({ page }, info) => {
    // Cloudflare answers nothing, so that whatever would wait for it waits for good.
    await page.route('https://challenges.cloudflare.com/**', () => {});
    const cloudflare = requestsToCloudflare(page);
    const posted = page.waitForRequest((request) => request.method() === 'POST');
    await open(page, info, 'GUARDED', path);
    await unguarded(page);
    if (path === 'signup' && !hasScript(info)) {
      await expect(page.locator('.ae-needs-script')).toHaveCount(1);
    }
    expect(cloudflare).toHaveLength(path === 'signup' && hasScript(info) ? 1 : 0);
    await axe(page, info);

    await provider(page).click();
    const body = new URLSearchParams((await posted).postData()!);
    expect([...body.keys()].sort()).toEqual(['csrf_token', 'method', 'provider']);
    await atProvider(page, someone());
    // A User who is made by a provider has no address to be shown.
    expect(await signedIn(page)).toMatch(/^usr_/);
  });
}

test('a press that waits for the check is let go of by the button of a provider', async ({
  page,
}, info) => {
  test.skip(!hasScript(info), 'Turnstile needs a script.');
  await fakeTurnstile(page, { mode: 'hold' });
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') {
      posts.push(new URLSearchParams(request.postData()!).get('method')!);
    }
  });
  // What is sent comes to nothing, so that the page is still there when the token arrives.
  await page.route(`${originOf('GUARDED')}/v1/**`, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 204 }) : route.continue(),
  );

  await open(page, info, 'GUARDED');
  await page.getByRole('link', { name: 'Get a code by email instead' }).click();
  await page.getByLabel('Email').fill(someone());
  await button(page, 'Send code').click();
  const waiting = page.getByText(/^Checking that you are not a robot/);
  await expect(waiting).toBeVisible();

  await provider(page).click();
  await expect(waiting).toHaveCount(0);
  // The token of the press that was let go of arrives, and sends nothing.
  expect(await page.evaluate(() => window.fakeTurnstile.held.length)).toBeGreaterThan(0);
  await solve(page);
  await expect(page.locator('input[name=cf-turnstile-response]')).toHaveValue(/^pass\./);
  expect(posts).toEqual(['provider']);
});

test('a sign-up that is guarded, with no site key, shows its providers alone', async ({
  page,
}, info) => {
  await open(page, info, 'GUARDED_NO_KEY', 'signup');
  await expect(provider(page)).toBeVisible();
  await expect(
    page.locator('.ae-or, .ae-turnstile, .ae-root input:not([type=hidden])'),
  ).toHaveCount(0);
  await unguarded(page);
  // At signing in a password is never guarded, and stays under the divider.
  await open(page, info, 'GUARDED_NO_KEY');
  await expect(page.locator('.ae-or')).toHaveCount(1);
  await expect(page.locator('input[name=password]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get a code by email instead' })).toHaveCount(0);

  await provider(page).click();
  await atProvider(page, someone());
  expect(await signedIn(page)).toMatch(/^usr_/);
});

test('the marks need no inline style, and stay in a forced palette', async ({ page }, info) => {
  await open(page, info, 'MAIN');
  const mark = page.locator('.ae-mark-google');
  const unguarded = await mark.screenshot();
  const refused: string[] = [];
  page.on('console', (entry) => {
    if (entry.text().includes('Content Security Policy')) refused.push(entry.text());
  });
  // As strict as the example can be for its styles and pictures. Its own scripts are inline.
  await page.route('**/flows/login?*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'; img-src 'self'",
      },
    });
  });
  const reloaded = await page.reload();
  expect(reloaded!.headers()['content-security-policy']).toContain("style-src 'self'");
  await ready(page, info);
  // Served by the application itself, as its production build has it.
  const picture = await mark.evaluate((element) => getComputedStyle(element).backgroundImage);
  const address = new URL(picture.slice('url("'.length, -'")'.length));
  expect(address.origin).toBe(originOf('MAIN'));
  expect(address.pathname).toMatch(/^\/_next\/static\/media\/google-g\.[^/]*png$/);
  expect((await page.request.get(address.href)).headers()['content-type']).toBe('image/png');

  await expect(page.locator('.ae-providers [style]')).toHaveCount(0);
  await expect.poll(async () => (await mark.screenshot()).equals(unguarded)).toBe(true);
  expect(refused.filter((text) => /style|google-g/.test(text))).toEqual([]);

  // A mark that was not painted would leave the button as it is without it.
  const button = page.locator('.ae-provider', { has: mark });
  for (const forced of [false, true]) {
    await page.emulateMedia({ forcedColors: forced ? 'active' : 'none' });
    const shown = await button.screenshot();
    await mark.evaluate((element) => ((element as HTMLElement).style.visibility = 'hidden'));
    expect((await button.screenshot()).equals(shown), `forced colours: ${forced}`).toBe(false);
    await mark.evaluate((element) => ((element as HTMLElement).style.visibility = ''));
  }
});

test('somebody new gets an account, and is signed in by it again', async ({ page }, info) => {
  const email = someone();
  await open(page, info, 'MAIN', 'signup');
  await provider(page).click();
  await atProvider(page, email);

  const id = await signedIn(page);
  const user = await admin('MAIN', 'GET', `/users/${id}`);
  expect(user.external_identities.map((identity) => identity.provider)).toEqual(['line']);

  await page.context().clearCookies();
  await open(page, info, 'MAIN');
  await provider(page).click();
  await atProvider(page, email);
  expect(await signedIn(page)).toBe(id);
});

for (const path of ['login', 'signup']) {
  test(`somebody known is signed in from /flows/${path}`, async ({ page }, info) => {
    const user = await newUser('MAIN');
    await open(page, info, 'MAIN', path);
    await provider(page).click();
    await atProvider(page, user.email);

    expect(await signedIn(page)).toBe(user.id);
  });
}

test('back from the provider, another way or the same one can be taken', async ({ page }, info) => {
  const user = await newUser('MAIN');
  await open(page, info, 'MAIN');
  await provider(page).click();
  await expect(page).toHaveURL(/\/authorize\?/);
  await page.goBack();
  await ready(page, info);
  await expect(provider(page)).not.toHaveAttribute('aria-disabled');
  await provider(page).click();
  await expect(page).toHaveURL(/\/authorize\?/);
  await page.goBack();
  await ready(page, info);
  await submit(page, user.email);

  expect(await signedIn(page)).toBe(user.id);
});

test('a second press is held back, and the button pressed is the one sent', async ({
  page,
}, info) => {
  await open(page, info, 'MAIN');
  const posted: string[] = [];
  // Answered with nothing to show, so that the page stays as it is while it sends.
  await page.route('**/browser/flows/**', (route) => {
    posted.push(route.request().postData()!);
    return route.fulfill({ status: 204 });
  });
  await provider(page).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(new URLSearchParams(posted[0]).get('provider')).toBe('line');
  expect(new URLSearchParams(posted[0]).get('method')).toBe('provider');
  if (!hasScript(info)) return;
  await expect(provider(page)).toHaveAttribute('aria-disabled', 'true');
  await provider(page, 'staff-sso').click({ force: true });
  await provider(page).press('Enter');
  expect(posted).toHaveLength(1);

  // What a browser says when it brings a page back as it was left.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
  await expect(provider(page)).not.toHaveAttribute('aria-disabled');
  await provider(page, 'staff-sso').click();
  await expect.poll(() => posted.length).toBe(2);
  expect(new URLSearchParams(posted[1]).get('provider')).toBe('staff-sso');
});

test('Enter in a field signs in with the password, and goes to no provider', async ({
  page,
}, info) => {
  const user = await newUser('MAIN');
  await open(page, info, 'MAIN');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Password', { exact: true }).press('Enter');

  expect(await signedIn(page)).toBe(user.id);
});

test('a change of mind at the provider is told as news and not as a failure', async ({
  page,
}, info) => {
  for (const path of ['login', 'signup']) {
    await open(page, info, 'MAIN', path);
    await provider(page).click();
    await atProvider(page, someone(), { answer: 'Refuse' });

    await expect(news(page)).toHaveText(cancelled);
    await expect(news(page)).toHaveAttribute('role', 'status');
    // Read with whatever has the focus when the page has loaded.
    await expect(page.locator(':focus')).toHaveAccessibleDescription(new RegExp(cancelled));
    await expect(alert(page)).toBeEmpty();
    await expect(provider(page)).toBeVisible();
    await axe(page, info);
  }
});

test('what a provider got wrong is said over the form', async ({ page }, info) => {
  await open(page, info, 'WRONG');
  await provider(page).click();
  await atProvider(page, someone(), { answer: 'Answer wrongly' });
  await expect(alert(page)).toHaveText('That did not work. Try again, or choose another way');
  await expect(page.getByLabel('Email')).toBeVisible();

  await provider(page, 'broken').click();
  await atProvider(page, someone());
  await expect(alert(page)).toHaveText(notAvailable);

  await provider(page, 'gone').click();
  await expect(alert(page)).toHaveText(
    'That service cannot be reached right now. Try again later, or choose another way',
  );
  await expect(page).toHaveURL(/\/flows\/login\?flow=flw_/);
});

test('an address that has an account and is not linked says what to do', async ({ page }, info) => {
  const user = await newUser('UNLINKED');
  await open(page, info, 'UNLINKED');
  await provider(page).click();
  await atProvider(page, user.email);

  await expect(alert(page)).toHaveText(linkRequired);
  await submit(page, user.email);
  expect(await signedIn(page)).toBe(user.id);
});

test('where sign-up is closed, somebody new is told and somebody known gets in', async ({
  page,
}, info) => {
  await open(page, info, 'CLOSED');
  await provider(page).click();
  await atProvider(page, someone());
  await expect(alert(page)).toHaveText(noAccount);

  const user = await newUser('CLOSED');
  await provider(page).click();
  await atProvider(page, user.email);
  expect(await signedIn(page)).toBe(user.id);
});

test('at `closed` what was wrong with the provider is said too', async ({ page }, info) => {
  const tenant = hasScript(info) ? 'CLOSING' : 'CLOSING_NO_JS';
  const user = await newUser(tenant);
  await open(page, info, tenant, 'signup');
  await provider(page).click();
  await expect(page).toHaveURL(/\/authorize\?/);
  await admin(tenant, 'PATCH', '/tenant/configuration', { sign_up: 'closed' });
  await atProvider(page, user.email);

  await expect(heading(page)).toHaveText('Sign-up is closed');
  await expect(alert(page)).toHaveText(linkRequired);
  await expect(heading(page)).toHaveAccessibleDescription(new RegExp(linkRequired));
  await expect(page.locator('.ae-providers')).toHaveCount(0);

  await admin(tenant, 'PATCH', '/tenant/configuration', { sign_up: 'open' });
  await open(page, info, tenant, 'signup');
  await provider(page).click();
  await expect(page).toHaveURL(/\/authorize\?/);
  await admin(tenant, 'PATCH', '/tenant/configuration', { sign_up: 'closed' });
  await atProvider(page, someone(), { answer: 'Refuse' });

  // No other way is spoken of, since there is none.
  await expect(news(page)).toHaveText('You did not continue there');
  await expect(heading(page)).toHaveAccessibleDescription(/You did not continue there/);
  await expect(alert(page)).toBeEmpty();
});

test('a Second Factor follows in the same flow', async ({ page }, info) => {
  const email = someone();
  await open(page, info, 'SECOND');
  await provider(page).click();
  await atProvider(page, email);

  // Every account of this Tenant has one, so a new one sets it up.
  await expect(heading(page)).toHaveText('Add an authenticator app');
  const secret = (await page.locator('.ae-secret').textContent())!.replaceAll(' ', '');
  await page.getByLabel('6-digit code').fill(totp(secret));
  await button(page, 'Confirm').click();
  await expect(heading(page)).toHaveText('Keep your recovery codes');
  await page.getByRole('checkbox').check();
  await button(page, 'Continue').click();
  const id = await signedIn(page);

  await page.context().clearCookies();
  await open(page, info, 'SECOND');
  await provider(page).click();
  await atProvider(page, email);
  await expect(heading(page)).toHaveText('Confirm it is you');
  await page.getByLabel('6-digit code').fill(totp(secret, 1));
  await button(page, 'Confirm').click();
  expect(await signedIn(page)).toBe(id);
});

test('a missing Identifier follows in the same flow', async ({ page }, info) => {
  const phone = `+668${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  await open(page, info, 'IDENTIFIER');
  await provider(page).click();
  await atProvider(page, someone());

  await expect(page.getByLabel('Phone number')).toBeVisible();
  await ready(page, info);
  await page.getByLabel('Phone number').fill(phone);
  await button(page, 'Send code').click();
  const { code } = await message(phone);
  await page.getByLabel('6-digit code').fill(code!);
  await button(page, 'Confirm').click();
  await signedIn(page);
});

test('a consent follows in a sign-in for an application', async ({ page }, info) => {
  await page.goto(`${env('E2E_SIGN_OUT_OTHER_URL')}/enter?client=Portal&scope=openid+email`);
  await expect(page.locator('.ae-lead')).toHaveText('to continue to Portal');
  await ready(page, info);
  await provider(page).click();
  await atProvider(page, someone());

  await expect(page).toHaveURL(/\/flows\/consent\?consent_challenge=occ_/);
  await ready(page, info);
  await button(page, 'Allow').click();
  await expect(page.getByRole('heading', { name: 'Inside' })).toBeVisible();
});

test('a Tenant with only providers shows them alone, with no divider', async ({ page }, info) => {
  for (const path of ['login', 'signup']) {
    await open(page, info, 'ONLY', path);

    await expect(provider(page, 'Google')).toBeVisible();
    await expect(page.locator('.ae-or')).toHaveCount(0);
    await expect(page.locator('input[type=email]')).toHaveCount(0);
    await axe(page, info);
  }
  const user = await newUser('ONLY');
  await open(page, info, 'ONLY');
  await provider(page).click();
  await atProvider(page, user.email);
  expect(await signedIn(page)).toBe(user.id);
});

test('GitHub is asked at its own address', async ({ page }, info) => {
  await open(page, info, 'MAIN');
  const sent: string[] = [];
  // auth-engine's answer is read and not followed: nothing is asked of GitHub.
  await page.route('**/browser/flows/**', async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    sent.push(response.headers()['location']!);
    await route.fulfill({ body: 'Stopped here', contentType: 'text/plain' });
  });
  await provider(page, 'GitHub').click();
  await expect(page.getByText('Stopped here')).toBeVisible();

  const address = new URL(sent[0]!);
  expect(address.origin + address.pathname).toBe('https://github.com/login/oauth/authorize');
  expect(address.searchParams.get('redirect_uri')).toBe(
    `${env('E2E_PROVIDERS_API_URL')}/v1/social-sign-ins/callback`,
  );
});

test('without a public URL at auth-engine, a provider is not available', async ({ page }, info) => {
  await page.goto(`${env('E2E_PROVIDERS_UNSTARTED_URL')}/flows/login`);
  await ready(page, info);
  await provider(page, 'Google').click();

  await expect(alert(page)).toHaveText(notAvailable);
  await expectLogged('unstarted', 'A sign_in flow was answered with "public_url_not_configured".');
});
