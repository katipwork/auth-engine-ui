import { expect, type Page } from '@playwright/test';
import type { Message } from '../stack/receiver.js';
import { password } from '../stack/flows.js';

export { password };
export const env = (name: string) => process.env[name]!;

export const wrongCredentials = 'The email or password is not right';
export const notAvailable = 'Signing in is not available';

/** For axe, which leaves this rule off unless asked: what is pressed is large or apart enough. */
export const targetSize = { rules: { 'target-size': { enabled: true } } };

export const alert = (page: Page) => page.locator('.ae-alert');

/** Everything the server sent to the page, but for `Set-Cookie`, which no script can read. */
export function record(page: Page) {
  const received: Promise<string>[] = [];
  page.on('response', (response) => {
    received.push(
      (async () => {
        const headers = await response.allHeaders();
        delete headers['set-cookie'];
        // A redirect has no body.
        const body = await response.text().catch(() => '');
        return `${response.url()}\n${JSON.stringify(headers)}\n${body}`;
      })(),
    );
  });
  return async () => (await Promise.all(received)).join('\n');
}

/** Fails when a Session token is anywhere that a script on the page could read it. */
export async function expectNoToken(page: Page, received: string) {
  const readable = await page.evaluate(() =>
    JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }, location.href]),
  );
  for (const text of [received, readable, await page.content()]) {
    expect(text).not.toMatch(/st_[0-9a-f]{16}|session_token/);
  }
}

/**
 * The newest message to an address or a number, once there are `count` of them. auth-engine
 * delivers after it has answered.
 */
export async function message(to: string, language = 'en', count = 1): Promise<Message> {
  let found: Message[] = [];
  await expect
    .poll(
      async () => {
        const response = await fetch(`${env('E2E_MESSAGES_URL')}?to=${encodeURIComponent(to)}`);
        found = ((await response.json()) as Message[]).filter(
          (entry) => entry.language === language,
        );
        return found.length;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(count);
  return found.at(-1)!;
}

/** Whether auth-engine sends on a tab whose browser has signed in in another, from 0.5.1 on. */
export function sendsOnASecondTab() {
  const [major, minor, patch] = env('E2E_AUTH_ENGINE_RELEASE').split('.').map(Number);
  return major! > 0 || minor! > 5 || (minor === 5 && patch! >= 1);
}

export const needsSecondTab = 'auth-engine 0.5.1 or newer sends a second tab on';

/** Whether auth-engine lists the fields of Traits and asks for them at sign-in, from 0.6.0 on. */
export function listsTraits() {
  const [major, minor] = env('E2E_AUTH_ENGINE_RELEASE').split('.').map(Number);
  return major! > 0 || minor! >= 6;
}

export const needsTraits = 'auth-engine 0.6.0 or newer lists the fields of Traits';

/** Whether auth-engine has the setting-flow, from 0.7.0 on. */
export function listsSettings() {
  const [major, minor] = env('E2E_AUTH_ENGINE_RELEASE').split('.').map(Number);
  return major! > 0 || minor! >= 7;
}

export const needsSettings = 'auth-engine 0.7.0 or newer has the setting-flow';
