import { defineConfig, devices } from '@playwright/test';
import { generatePassphrase, resolveE2eSettings } from './playwright.settings';

// The Playwright config runs in Node. This project has no Node type definitions, so the one global it uses is
// declared here; the declaration is module-scoped and does not clash with a real one.
declare const process: { env: Record<string, string | undefined> };

// A synthetic passphrase for this run only. The API seeds its demo profiles with it and the specs type it into the
// sign-in form. A caller can supply their own (for example when reusing a server they started); it is never logged.
const demoPassphrase = (process.env.RETAILPULSE_DEMO_PASSPHRASE ??= generatePassphrase());

const isContinuousIntegration = Boolean(process.env.CI);
const { frontendPort, apiPort, frontendUrl, apiUrl, reuseExistingServer } = resolveE2eSettings(process.env);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: isContinuousIntegration,
  retries: isContinuousIntegration ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: frontendUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node src/main.mjs',
      cwd: '../retailpulse-backend',
      url: `${apiUrl}/api/v1/health`,
      reuseExistingServer,
      timeout: 30_000,
      env: {
        PORT: String(apiPort),
        RETAILPULSE_DB_PATH: ':memory:',
        RETAILPULSE_E2E_FRONTEND_ORIGIN: frontendUrl,
        // These flows exercise populated reports, so they opt in to synthetic fixtures. A fresh install is
        // empty by default; playwright.empty.config.ts covers that case.
        RETAILPULSE_PROFILE: 'demo',
        RETAILPULSE_DEMO_PASSPHRASE: demoPassphrase,
      },
    },
    {
      command: `npm run dev -- --port ${frontendPort}`,
      url: frontendUrl,
      reuseExistingServer,
      timeout: 30_000,
      env: {
        VITE_RETAILPULSE_API_BASE_URL: `${apiUrl}/api/v1`,
        VITE_IS_MOCK: process.env.VITE_IS_MOCK ?? 'true',
        VITE_MOCK_API_BASE_URL: process.env.VITE_MOCK_API_BASE_URL ?? `${apiUrl}/api/v1`,
        VITE_REAL_API_BASE_URL: process.env.VITE_REAL_API_BASE_URL ?? `${apiUrl}/api/v1`,
      },
    },
  ],
});
