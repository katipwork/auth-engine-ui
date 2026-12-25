import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    alias: {
      // Refuses to load outside the server build of Next.js, which the tests are not.
      'server-only': fileURLToPath(new URL('test/empty.ts', import.meta.url)),
    },
  },
});
