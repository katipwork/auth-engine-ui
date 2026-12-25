// The link in a sign-in message, against a released auth-engine.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sessionsOf } from '../stack/tenants.js';
import { alert, env, message } from './support.js';

const origin = () => env('E2E_CODE_URL');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const go = (page: Page) => page.getByRole('button', { name: 'Sign in', exact: true });

/** The link of a message, asked for as the page would ask. */
async function linkFor(page: Page, email: string) {
  const asked = await page.request.post(`${origin()}/auth-engine/v1/sign-in-codes`, {
    headers: { origin: origin() },
    data: { email },
  });
  expect(asked.status()).toBe(202);
  const link = new URL((await message(email)).link!);
  expect(link.pathname).toBe('/login');
  return {
    address: link.href,
    challengeId: link.searchParams.get('challenge_id')!,
    code: link.searchParams.get('code')!,
  };
}

const sessionsOfUser = async (name: string) => {
  const users = JSON.parse(env('E2E_CODE_USERS')) as Record<string, string>;
  const sessions = await sessionsOf(
    env('E2E_AUTH_ENGINE_URL'),
    env('E2E_CODE_SECRET_KEY'),
    users[name]!,
  );
  return sessions.count;
};

test('the link arrives as "Continue", leaves the address, and signs in only on a click', async ({
  page,
}) => {
  const link = await linkFor(page, 'link@example.com');
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/auth-engine/')) sent.push(request.url());
  });
  const logged: string[] = [];
  page.on('console', (entry) => logged.push(entry.text()));

  // What the server sends, before any script runs.
  const html = await (await page.request.get(link.address)).text();
  expect(html).toContain('Continue signing in');
  expect(html).not.toContain('current-password');

  await page.goto(`${origin()}/`);
  await page.goto(`${link.address}&tag=a+b#part`);
  await expect(heading(page, 'Continue signing in')).toBeVisible();
  await expect(go(page)).toBeEnabled();
  // Every other parameter is as it was.
  await expect(page).toHaveURL(`${origin()}/login?from=mail%20box&tag=a+b#part`);
  const stored = () =>
    page.evaluate(() =>
      JSON.stringify([history.state, { ...localStorage }, { ...sessionStorage }, document.cookie]),
    );
  for (const value of [link.challengeId, link.code]) {
    await expect.poll(stored).not.toContain(value);
    expect(await page.locator('a').evaluateAll((all) => all.map((a) => a.outerHTML))).not.toContain(
      value,
    );
  }

  // Loading the page used nothing up.
  await page.waitForLoadState('networkidle');
  expect(sent).toEqual([]);
  expect(await sessionsOfUser('link')).toBe(0);
  expect(await new AxeBuilder({ page }).include('.ae-root').analyze()).toMatchObject({
    violations: [],
  });

  await page.goBack();
  await expect(page).toHaveURL(`${origin()}/`);
  await page.goForward();
  await expect(page).toHaveURL(`${origin()}/login?from=mail%20box&tag=a+b#part`);

  // Opened once more, since going forward gives the page without the link.
  await page.goto(link.address);
  await go(page).click();

  await expect(page).toHaveURL(`${origin()}/account`);
  expect(await sessionsOfUser('link')).toBe(1);
  expect(logged.join('\n')).not.toContain(link.challengeId);
  expect(logged.join('\n')).not.toContain(link.code);
});

test('a link opened a second time says so, and offers a new code', async ({ page, context }) => {
  const link = await linkFor(page, 'twice@example.com');
  await page.goto(link.address);
  await go(page).click();
  await expect(page).toHaveURL(`${origin()}/account`);
  await context.clearCookies();

  await page.goto(link.address);
  await go(page).click();

  await expect(alert(page)).toHaveText('This link no longer works. Ask for a new code to sign in');
  await expect(go(page)).toHaveCount(0);
  await expect(heading(page, 'Continue signing in')).toBeFocused();
  await page.getByRole('button', { name: 'Ask for a new code' }).click();
  await expect(heading(page, 'Get a code by email')).toBeFocused();
  await expect(alert(page)).toBeEmpty();
});

test('the keyboard alone follows a link', async ({ page }) => {
  const link = await linkFor(page, 'followed@example.com');
  await page.goto(link.address);
  await expect(go(page)).toBeEnabled();

  await page.keyboard.press('Tab');
  await expect(go(page)).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(`${origin()}/account`);
});

for (const search of [
  'code=123456',
  'challenge_id=chl_1',
  'challenge_id=chl_1&code=1&code=2',
  `challenge_id=${'a'.repeat(1000)}&code=123456`,
]) {
  test(`?${search.slice(0, 40)} is not a link`, async ({ page }) => {
    await page.goto(`${origin()}/login?${search}`);

    await expect(heading(page, 'Sign in')).toBeVisible();
    await expect(go(page)).toBeEnabled();
    await expect(page).toHaveURL(`${origin()}/login?${search}`);
  });
}
