import { expect, test } from 'vitest';

test('the entry point loads and exports nothing yet', async () => {
  const entry = await import('./index.js');

  expect(Object.keys(entry)).toEqual([]);
});
