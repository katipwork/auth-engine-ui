import { request, type IncomingMessage } from 'node:http';
import { expect, type Page } from '@playwright/test';
import type { Message } from '../stack/receiver.js';
import { password } from '../stack/setup.js';

export { password };
export const env = (name: string) => process.env[name]!;

export const wrongCredentials = 'The email or password is not right';
export const unreachable = 'We cannot reach the sign-in service. Try again in a moment';
export const notAvailable = 'Signing in is not available';

export async function signIn(page: Page, email: string, secret = password, origin = '') {
  await page.goto(`${origin}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** For axe, which leaves this rule off unless asked: what is pressed is large or apart enough. */
export const targetSize = { rules: { 'target-size': { enabled: true } } };

export const alert = (page: Page) => page.locator('.ae-alert');

/** A request whose path and headers are sent exactly as written, which `fetch` would not do. */
export function raw(
  port: number | string,
  path: string,
  {
    method = 'POST',
    headers = {},
    body,
  }: { method?: string; headers?: Record<string, string>; body?: object } = {},
) {
  return new Promise<{ status: number; headers: IncomingMessage['headers']; body: string }>(
    (resolve, reject) => {
      const sent = request(
        {
          host: '127.0.0.1',
          port,
          method,
          path,
          headers: {
            host: `localhost:${port}`,
            origin: `http://localhost:${port}`,
            'content-type': 'application/json',
            ...headers,
          },
        },
        (response) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () =>
            resolve({ status: response.statusCode!, headers: response.headers, body: text }),
          );
        },
      );
      sent.on('error', reject);
      sent.end(body ? JSON.stringify(body) : undefined);
    },
  );
}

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
