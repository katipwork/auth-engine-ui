import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { alert, env, targetSize } from '../support.js';
import { hasScript, submit, submitButton, userOf } from './support.js';

const site = () => env('E2E_SIGN_OUT_URL');
const other = () => env('E2E_SIGN_OUT_OTHER_URL');

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/**
 * Enters the application, signing in here when auth-engine asks for it, and tells whether it did.
 */
async function enter(page: Page, info: TestInfo, client = 'Forum', user = 'ada') {
  await page.goto(`${other()}/enter?client=${client}`);
  const inside = page.getByRole('heading', { name: 'Inside' });
  await expect(inside.or(submitButton(page))).toBeVisible();
  const asked = await submitButton(page).isVisible();
  if (asked) {
    if (hasScript(info)) await expect(page.locator('.ae-show')).toBeVisible();
    await submit(page, userOf(user, info));
  }
  await expect(inside).toBeVisible();
  return asked;
}

/** Signs out in the application, which sends the person to the page under test. */
async function leave(page: Page, info: TestInfo, client = 'Forum', query = '') {
  await page.goto(`${other()}/leave?client=${client}${query}`);
  await expect(page).toHaveURL(/\/flows\/logout/);
  await hydrated(page, info);
}

/**
 * Waits until the script has taken over the form, where there is a script and a form: a press
 * before that is posted by the browser itself. The property is one that React puts on what it
 * has taken over.
 */
async function hydrated(page: Page, info: TestInfo) {
  await page.waitForLoadState('load');
  if (!hasScript(info)) return;
  await page.waitForFunction(() => {
    const form = document.querySelector('.ae-root form');
    return !form || Object.keys(form).some((key) => key.startsWith('__react'));
  });
}

async function signedInHere(page: Page, origin = site()) {
  await page.goto(`${origin}/flows/account`);
  const account = page.getByRole('heading', { name: 'Your account' });
  await expect(account.or(submitButton(page))).toBeVisible();
  return account.isVisible();
}

const left = (page: Page) => expect(page).toHaveURL(`${other()}/left?state=left`);

test('signing out ends everything in the browser, once it is pressed', async ({ page }, info) => {
  expect(await enter(page, info)).toBe(true);
  await leave(page, info);

  await expect(heading(page)).toHaveText('Sign out everywhere?');
  await expect(page.locator('.ae-lead')).toHaveText('You chose to sign out from Forum');
  await expect(page.locator('.ae-text')).toHaveText(
    'You will be signed out of Tea House, and of the other sites you entered with this account ' +
      'in this browser',
  );
  const posted = page.waitForRequest((request) => request.method() === 'POST');
  await button(page, 'Sign out').click();

  // By the script where there is one, and by the browser itself where there is none.
  expect((await posted).headers()['next-action'] !== undefined).toBe(hasScript(info));
  await left(page);
  expect(await signedInHere(page)).toBe(false);
  expect(await enter(page, info)).toBe(true);
});

test('staying signed in ends nothing here', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  await button(page, 'Stay signed in').click();

  await left(page);
  expect(await signedInHere(page)).toBe(true);
  expect(await enter(page, info)).toBe(false);
});

for (const [setting, client, origin] of [
  ['the setting of one application', 'Shop', 'E2E_SIGN_OUT_URL'],
  ['the setting of all applications', 'Blog', 'E2E_SIGN_OUT_APPLICATION_URL'],
] as const) {
  test(`with ${setting}, only the application is signed out of`, async ({ page }, info) => {
    await enter(page, info, client);
    await leave(page, info, client);

    await expect(heading(page)).toHaveText(`Signed out of ${client}`);
    await expect(page.locator('.ae-lead')).toHaveText('You are still signed in to Tea House');
    await expect(page.getByRole('button')).toHaveCount(1);
    await button(page, `Back to ${client}`).click();

    await left(page);
    expect(await signedInHere(page, env(origin))).toBe(true);
    expect(await enter(page, info, client)).toBe(false);
  });
}

test('a form cannot choose more than the setting of its application', async ({ page }, info) => {
  await enter(page, info, 'Shop');
  await leave(page, info, 'Shop');
  await button(page, 'Back to Shop').evaluate((element) => {
    (element as HTMLButtonElement).value = 'accept';
  });
  await button(page, 'Back to Shop').click();

  await left(page);
  expect(await signedInHere(page)).toBe(true);
  expect(await enter(page, info, 'Shop')).toBe(false);
});

test('a Session here of somebody else than the one signing out ends too', async ({
  page,
  context,
}, info) => {
  await enter(page, info);
  // Another person signs in here, in the browser that the first is still signed in to the
  // provider of. Only a navigation from the page itself ends such a Session.
  await context.clearCookies({ name: '__Host-auth_engine_session' });
  await page.goto(`${site()}/flows/login`);
  await submit(page, userOf('grace', info));
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();

  await leave(page, info);
  await button(page, 'Sign out').click();

  await left(page);
  expect(await signedInHere(page)).toBe(false);
});

test('opening the page, or loading it from another site, signs nobody out', async ({
  page,
}, info) => {
  await enter(page, info);
  await leave(page, info);
  const address = page.url();

  // As a link checker reads ahead, and as another site loads it as a picture and in a frame.
  expect((await page.request.get(address)).ok()).toBe(true);
  await page.goto(other());
  const loaded = page.waitForResponse((response) => response.url() === address);
  await page.setContent(`<img src="${address}"><iframe src="${address}"></iframe>`);
  await loaded;
  await page.waitForLoadState('load');

  expect(await signedInHere(page)).toBe(true);
  expect(await enter(page, info)).toBe(false);
});

/** What the form of the page holds, as the server writes it for a browser with no script. */
async function formOf(page: Page, address: string) {
  const html = await (await page.request.get(address)).text();
  const reader = await page.context().newPage();
  // Nothing of it is loaded or run: it is only read.
  await reader.route('**', (route) => route.abort());
  await reader.setContent(/<form[\s\S]*?<\/form>/.exec(html)![0]);
  const fields = await reader.locator('input').evaluateAll((inputs) =>
    inputs.map((input) => {
      const { name, value } = input as HTMLInputElement;
      return [name, value] as const;
    }),
  );
  await reader.close();
  return Object.fromEntries(fields);
}

test('a form posted from another site changes nothing', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  const address = page.url();
  const fields = await formOf(page, address);
  const post = (headers: Record<string, string>) =>
    page.request.post(address, {
      headers,
      multipart: { ...fields, answer: 'accept' },
      maxRedirects: 0,
    });

  // With no `Origin`, which Next.js lets through: the page's own check has to refuse it.
  expect((await post({})).status()).toBe(200);
  expect((await post({ 'Sec-Fetch-Site': 'cross-site' })).status()).toBe(200);
  expect((await post({ Origin: 'null' })).ok()).toBe(false);
  // A form of another site that holds all that the page's own does.
  await page.goto(other());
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
  const refused = page.waitForResponse((response) => response.request().method() === 'POST');
  await button(page, 'Press').click();
  expect((await refused).ok()).toBe(false);

  expect(await signedInHere(page)).toBe(true);
  expect(await enter(page, info)).toBe(false);
  // The request still waits, and the same post from the page's own origin answers it.
  const answered = await post({ 'Sec-Fetch-Site': 'same-origin' });
  expect(answered.status()).toBe(303);
  // Sent on to auth-engine, on this host.
  expect(answered.headers()['location']).toContain(`${site()}/v1/`);
});

test('the keyboard alone answers', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  await page.keyboard.press('Tab');
  await expect(button(page, 'Sign out')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Stay signed in')).toBeFocused();
  await page.keyboard.press('Enter');

  await left(page);
});

test('a request that was answered already says so, and does not claim more', async ({
  page,
  context,
}, info) => {
  await enter(page, info);
  await leave(page, info);
  const second = await context.newPage();
  await second.goto(page.url());
  await hydrated(second, info);
  await button(page, 'Stay signed in').click();
  await left(page);

  // As a press on a page that the browser brought back, and as in a second tab.
  await button(second, 'Sign out').click();
  await expect(alert(second)).toHaveText(
    'This request to sign out has expired or was already used',
  );
  await expect(second.getByRole('button')).toHaveCount(0);
  await second.getByRole('link', { name: 'Go to Tea House' }).click();
  await expect(second.getByRole('heading', { name: 'Your account' })).toBeVisible();
});

test('an application that names no address to come back to', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info, 'Forum', '&back=no');
  await button(page, 'Stay signed in').click();
  await expect(page).toHaveURL(`${site()}/flows/logout`);
  await expect(heading(page)).toHaveText('Still signed in');
  await expect(page.locator('.ae-lead')).toHaveText('You are still signed in to Tea House');

  await enter(page, info);
  await leave(page, info, 'Forum', '&back=no');
  await button(page, 'Sign out').click();
  await expect(page).toHaveURL(`${site()}/flows/logout?logged_out=true`);
  await expect(heading(page)).toHaveText('Signed out');
  await expect(page.locator('.ae-lead')).toHaveText('You can close this page');
  await page.getByRole('link', { name: 'Sign in again' }).click();
  await expect(submitButton(page)).toBeVisible();
});

test('the address of a signed out person says so only where it is so', async ({ page }, info) => {
  await page.goto(`${site()}/flows/logout?logged_out=true`);
  await expect(heading(page)).toHaveText('Signed out');
  await page.goto(`${site()}/flows/logout`);
  await expect(heading(page)).toHaveText('Sign out');
  await expect(page.locator('.ae-lead')).toHaveText('There is nothing more to do on this page');

  await enter(page, info);
  await page.goto(`${site()}/flows/logout?logged_out=true`);
  await expect(heading(page)).toHaveText('Still signed in');
  expect(await signedInHere(page)).toBe(true);
});

test('an unknown request has words and a way on', async ({ page }) => {
  for (const challenge of ['ogc_unknown', '..', 'ogc_a&logout_challenge=ogc_b']) {
    await page.goto(`${site()}/flows/logout?logout_challenge=${challenge}`);
    await expect(alert(page)).toHaveText(
      'This request to sign out has expired or was already used',
    );
    await expect(page.getByRole('link', { name: 'Go to Tea House' })).toBeVisible();
  }
});

test('an auth-engine that cannot be reached is told, and tried again', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  const challenge = new URL(page.url()).searchParams.get('logout_challenge')!;
  const gate = (what: string) =>
    page.request.post(`${env('E2E_SIGN_OUT_GATE_URL')}/__gate?${what}=${challenge}`);
  const unreachable = 'We cannot reach the sign-in service. Try again in a moment';

  await gate('deny');
  await button(page, 'Sign out').click();
  // On the press, and by the page that a browser with no script loads after it.
  await expect(alert(page)).toHaveText(unreachable);
  await page.reload();
  await expect(alert(page)).toHaveText(unreachable);
  await expect(page.locator('.ae-lead')).toHaveText('We could not read the request to sign out');

  await gate('allow');
  await page.getByRole('link', { name: 'Try again' }).click();
  await hydrated(page, info);
  await button(page, 'Sign out').click();
  await left(page);
});

test('the page is in the language that the application asked for', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info, 'Forum', '&ui_locales=th-TH%20en');

  await expect(heading(page)).toHaveText('ออกจากระบบทั้งหมดไหม');
  await button(page, 'อยู่ในระบบต่อ').click();
  await left(page);
});

/**
 * Loads the page again with headers that an application might add to its document. A route of
 * Playwright sees no request that a redirect led to, which is how the page is first reached.
 */
async function reloadWith(page: Page, info: TestInfo, headers: Record<string, string>) {
  await page.route('**/flows/logout?*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
  });
  const response = await page.reload();
  expect(response!.headers()).toMatchObject(headers);
  await hydrated(page, info);
}

test('the buttons work under a Referrer-Policy of no-referrer', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  await reloadWith(page, info, { 'referrer-policy': 'no-referrer' });
  await button(page, 'Sign out').click();

  await left(page);
  expect(await signedInHere(page)).toBe(false);
});

test('a Content Security Policy lists where the redirects go', async ({ page }, info) => {
  await enter(page, info);
  await leave(page, info);
  const origins = `'self' ${env('E2E_SIGN_OUT_ISSUER_URL')} ${other()}`;
  await reloadWith(page, info, { 'content-security-policy': `form-action ${origins}` });
  await button(page, 'Sign out').click();

  await left(page);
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
      await enter(page, info);
      await leave(page, info);
      await check();
      await page.goto(`${site()}/flows/logout?logout_challenge=ogc_unknown`);
      await check();
      await page.goto(`${site()}/flows/logout`);
      await check();
      await enter(page, info, 'Shop');
      await leave(page, info, 'Shop');
      await check();
    });
  }

  test('a second press posts nothing, and a page brought back can be sent again', async ({
    page,
  }, info) => {
    await enter(page, info);
    await leave(page, info);
    let posts = 0;
    // Never answered, so that the page stays as it is while it sends.
    await page.route('**/flows/logout?*', (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      posts += 1;
    });
    await button(page, 'Sign out').click();
    await expect(button(page, 'Sign out')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'Stay signed in').click({ force: true });
    await button(page, 'Sign out').click({ force: true });
    await expect.poll(() => posts).toBe(1);

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
    await expect(button(page, 'Sign out')).not.toHaveAttribute('aria-disabled');
  });
});
