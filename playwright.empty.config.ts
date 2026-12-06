import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * A fresh install on the API's default profile (no RETAILPULSE_PROFILE): proves that no invented figures reach
 * the screen or the export. Same ports and data-mode switches as the main suite; run it on its own, not in
 * parallel with `npm run test:e2e`.
 */
const servers = Array.isArray(base.webServer) ? base.webServer : [];

export default defineConfig({
  ...base,
  testDir: './e2e',
  testMatch: '**/*.empty.ts',
  webServer: servers.map((server, index) =>
    // Index 0 is the API in playwright.config.ts. It runs through a wrapper that keeps the default profile (no
    // demo data) and creates one owner profile through `profile:create`, so the empty install can be signed in to.
    index === 0
      ? {
          ...server,
          command: 'node ../retailpulse-frontend/scripts/e2e-empty-api.mjs',
          env: { ...server.env, RETAILPULSE_PROFILE: '' },
        }
      : server,
  ),
});
