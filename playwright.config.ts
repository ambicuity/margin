import { defineConfig, devices } from '@playwright/test';

// Runs the frontend against the in-memory mock backend (no Tauri) so the
// smoke test can block every non-local request and prove the app is offline.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  use: { baseURL: 'http://localhost:1420', viewport: { width: 1440, height: 900 } },
  // WebKit is the engine behind Tauri's WKWebView on macOS.
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:1420',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
