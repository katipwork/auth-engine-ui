import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env['CI'],
  // PostgreSQL, auth-engine, the example application and the proxy in front of it.
  globalSetup: './stack/setup.ts',
  globalTimeout: 10 * 60_000,
  workers: 2,
  // The proxy of the main application. The setup says where it listens, before the tests run.
  use: {
    ...(process.env['E2E_URL'] ? { baseURL: process.env['E2E_URL'] } : {}),
    // Kept by CI, for a test that fails only now and then. All that a trace holds of a stack,
    // such as its cookies, is made for one run and is gone with it.
    trace: process.env['CI'] ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['flows/**', '**/tests/cache-on/**'],
      use: { ...devices['Desktop Chrome'] },
    },
    // The pages of Browser Flows, with a script and without one: they are the same pages.
    { name: 'flows', testMatch: 'flows/**/*.spec.ts', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'flows-no-js',
      testMatch: 'flows/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'], javaScriptEnabled: false },
    },
    // Every page once, and the ways in that differ, in the application built with Cache
    // Components on: with a script and without one.
    {
      name: 'cache-on',
      testMatch: '**/tests/cache-on/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'cache-on-no-js',
      testMatch: '**/tests/cache-on/*.spec.ts',
      use: { ...devices['Desktop Chrome'], javaScriptEnabled: false },
    },
  ],
});
