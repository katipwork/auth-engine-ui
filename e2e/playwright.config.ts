import { defineConfig, devices } from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env['CI'],
  use: { baseURL: `http://localhost:${port}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm --filter @katipwork/example start --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
