import { defineConfig, devices } from '@playwright/test';

// Run by the checks on GitHub, never on the owner's machine (CLAUDE.md).
const port = 4273;
export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 },
    baseURL: `http://127.0.0.1:${port}/discobot-rack/`, trace: 'retain-on-failure', screenshot: 'only-on-failure',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/discobot-rack/`, reuseExistingServer: false, timeout: 120_000,
    // Nothing is there: account.spec.ts answers for it.
    env: { VITE_API_URL: 'http://127.0.0.1:8787' },
  },
});
