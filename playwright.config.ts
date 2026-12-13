import { defineConfig, devices } from '@playwright/test';

// Runs the frontend against the in-memory mock backend (no Tauri) so the
// smoke test can block every non-local request and prove the app is offline.
const PERF = /perf\.spec\.ts$/;
// A server of the suite's own, started fresh each run: reusing a long-running
// `npm run dev` that has hot-reloaded edits gives tests that import app modules
// a second copy of the stores (docs/design/audit.md F-05).
const PORT = 1450;
const BASE_URL = `http://localhost:${PORT}`;
const VIEWPORT = { width: 1440, height: 900 };

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  use: { baseURL: BASE_URL, viewport: VIEWPORT },
  // WebKit is the engine behind Tauri's WKWebView on macOS.
  // Speed tests measure time, so they run on their own after everything else,
  // one engine after the other, never alongside other tests (roadmap #8). One
  // retry absorbs a single slow sample on a busy machine; Playwright still
  // reports it as flaky, and a real slowdown fails twice.
  // They are skipped on CI: shared macOS runners are virtualised and take ~35 ms per
  // keystroke even on a 100-word document, so the 50 ms budget measures the runner,
  // not Margin. Run them on a real Mac (`npx playwright test`).
  projects: [
    { name: 'webkit', testIgnore: PERF, use: { ...devices['Desktop Safari'], viewport: VIEWPORT } },
    { name: 'chromium', testIgnore: PERF, use: { ...devices['Desktop Chrome'], viewport: VIEWPORT } },
    ...(process.env.CI ? [] : [
      { name: 'perf-webkit', testMatch: PERF, fullyParallel: false, retries: 1, dependencies: ['webkit', 'chromium'],
        use: { ...devices['Desktop Safari'], viewport: VIEWPORT } },
      { name: 'perf-chromium', testMatch: PERF, fullyParallel: false, retries: 1, dependencies: ['perf-webkit'],
        use: { ...devices['Desktop Chrome'], viewport: VIEWPORT } },
    ]),
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
