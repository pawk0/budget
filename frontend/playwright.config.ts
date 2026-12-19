import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { defineConfig, devices } from '@playwright/test';

// Ports of their own, so that a backend or dev server already running for development (and its
// database) is never used by the tests.
const BACKEND_PORT = 8199;
const FRONTEND_PORT = 5199;

// A new database for each run, as the backend's schema may have changed since the last. The workers
// inherit the variable rather than each making a database of its own.
process.env.E2E_DATABASE_URL ??= `sqlite:///${join(mkdtempSync(join(tmpdir(), 'budget-e2e-')), 'budget.db')}`;

// A Chromium already installed, in place of the one `playwright install` downloads: e.g. a cloud
// sandbox's, which can be older than this Playwright's own.
const chromiumPath = process.env.E2E_CHROMIUM_PATH;

/** End-to-end tests: the real backend, the built app in front of it, and a browser. */
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // In CI, also an HTML report in playwright-report/, which the workflow keeps when a test fails.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    locale: 'en-US',
    // In CI, a failed test's trace and screenshot go into its report: steps, DOM, network and
    // console, to see what failed without running it again. Elsewhere, `--trace on` records them.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: process.env.CI ? 'only-on-failure' : 'off',
    ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `uv run --directory .. uvicorn backend.app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
      url: `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      env: { DATABASE_URL: process.env.E2E_DATABASE_URL },
      reuseExistingServer: false,
    },
    {
      // The production build, as it will be served, rather than the dev server; this also leaves the
      // dev server, of which Vite allows one per project, free for development.
      command: `vite build && vite preview --port ${FRONTEND_PORT} --strictPort`,
      url: `http://localhost:${FRONTEND_PORT}`,
      env: { API_URL: `http://127.0.0.1:${BACKEND_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
