import { expectTypeOf, test } from 'vitest';
import type { SearchParams } from './index.js';

// `next build --webpack` writes types that hold the `searchParams` of a page to a `Promise`, and
// refuses a page whose own type takes anything beside it. The type check is what runs this.
test('the searchParams that a page is typed with are a Promise and nothing else', () => {
  expectTypeOf<SearchParams>().toExtend<Promise<unknown>>();
});
