// Twenty wrong passwords from one client address are free, and then that address waits. What a
// client writes in X-Forwarded-For must not become that address, behind the proxy of the README.
import { expect } from '@playwright/test';
import { alert, env, wrongCredentials } from '../support.js';
import { begin, hasScript, ready, submit, test } from './support.js';

test('behind the documented proxy, a forged address does not get round the wait', async ({
  page,
}, info) => {
  const origin = env(hasScript(info) ? 'E2E_ADDRESS_URL' : 'E2E_ADDRESS_NO_JS_URL');
  await begin(page, info, origin);

  /** A wrong password for an address of its own, so that only the client address is counted. */
  const guess = async (attempt: number) => {
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `203.0.113.${attempt}` });
    const posted = page.waitForResponse((response) => response.request().method() === 'POST');
    await submit(page, `guess-${attempt}@example.com`, 'guess');
    await posted;
    await page.waitForLoadState();
    await ready(page, info);
  };

  for (let attempt = 1; attempt <= 20; attempt += 1) {
    await guess(attempt);
    await expect(alert(page)).toHaveText(wrongCredentials);
  }
  for (let attempt = 21; attempt <= 24; attempt += 1) await guess(attempt);

  await expect(alert(page)).toContainText('Too many tries. You can try again in');
});
