import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';

// Same suite as playwright.config.js, but served on a dedicated port (4187) so it
// never collides with anything else that may be listening on 4173 on this machine.
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: 'http://localhost:4187' },
  webServer: {
    command: 'npx vite preview --port 4187 --strictPort',
    port: 4187,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
