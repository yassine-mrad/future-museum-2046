import { defineConfig, devices } from '@playwright/test';

/**
 * E2E setup:
 *  - a local Trystero ws-relay (signaling ONLY: encrypted SDP/ICE) on :8787
 *  - the production build of the app, compiled with VITE_SIGNAL_URL pointing to it and VITE_E2E=1 test hooks
 * Museum data between browsers then travels over real WebRTC DataChannels.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'node scripts/signal-server.mjs', port: 8787, reuseExistingServer: true, stdout: 'pipe' },
    {
      command: 'npm run build:e2e && npm run preview:e2e',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: true,
      timeout: 180_000,
      env: { VITE_SIGNAL_URL: 'ws://127.0.0.1:8787', VITE_E2E: '1' },
    },
  ],
});
