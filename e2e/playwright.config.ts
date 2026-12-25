import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env['CI'],
  // PostgreSQL, auth-engine, the example application and the proxy in front of it.
  globalSetup: './stack/setup.ts',
  globalTimeout: 10 * 60_000,
  workers: 2,
  // The proxy of the main application listens here.
  use: { baseURL: 'http://localhost:3100' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
