import { Suspense, type ReactElement } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { streamed } from './streamed.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

const page = async () => 'the page';

test('with Cache Components off a page is returned as it is', async () => {
  await expect(streamed(page, {})).resolves.toBe('the page');
});

// Also where nothing is filled in, as in a later Next.js that has no such setting.
test.each(['true', undefined])('a page is held where the setting is %s', (setting) => {
  vi.stubEnv('__NEXT_CACHE_COMPONENTS', setting);

  expect((streamed(page, {}) as ReactElement).type).toBe(Suspense);
});
