import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // As Next.js has it where Cache Components are off: a page is then returned as it is.
    env: { __NEXT_CACHE_COMPONENTS: 'false' },
    alias: {
      // Refuses to load outside the server build of Next.js, which the tests are not.
      'server-only': fileURLToPath(new URL('test/empty.ts', import.meta.url)),
    },
  },
});
