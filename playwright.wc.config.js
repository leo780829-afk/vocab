import { defineConfig } from '@playwright/test';

// Watercolor-refine run: same as playwright.config.js but on its own port (4187) so it never reuses another preview server.
export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4187',
    headless: true,
    hasTouch: true,
    launchOptions: { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] },
  },
  projects: [
    { name: 'hd', use: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 } },
    { name: 'uhd', use: { viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'npx vite preview --port 4187 --strictPort',
    port: 4187,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
