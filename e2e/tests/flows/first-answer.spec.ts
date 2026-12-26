// With Cache Components off, which the example has but for one build, the first answer is all
// there is to a page: a redirect, or the page whole, with nothing that a script has to show.
import { expect } from '@playwright/test';
import { env } from '../support.js';
import { begin, test } from './support.js';

test('the first answer is a redirect, and then the whole page', async ({ page }, info) => {
  const origin = env('E2E_FLOWS_URL');
  const first = await page.request.get(`${origin}/login`, { maxRedirects: 0 });
  expect(first.status()).toBe(307);
  expect(first.headers()['location']).toContain('/browser/sign-in');

  await begin(page, info);
  const answer = await (await page.request.get(page.url())).text();
  expect(answer).toContain('name="csrf_token"');
  expect(answer).not.toContain('id="S:');
  expect(answer).not.toContain('ae-waiting');
});
