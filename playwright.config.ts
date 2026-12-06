import { defineConfig, devices } from '@playwright/test';
import { resolveE2eSettings } from './playwright.settings';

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
