import { afterEach, describe, expect, it, vi } from 'vitest';
import { generatePassphrase, resolveE2eSettings } from '../playwright.settings';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('browser test passphrase', () => {
  it('is long, URL-safe and different on every run', () => {
    const first = generatePassphrase();

    expect(first).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(generatePassphrase()).not.toBe(first);
  });
});

describe('browser test settings (RP-R1)', () => {
  it('defaults to the isolated test ports and never reuses a running server', () => {
    const settings = resolveE2eSettings({});

    expect(settings.frontendPort).toBe(5703);
    expect(settings.apiPort).toBe(5704);
    expect(settings.frontendUrl).toBe('http://localhost:5703');
    expect(settings.apiUrl).toBe('http://127.0.0.1:5704');
    expect(settings.reuseExistingServer).toBe(false);
  });

  it('keeps the port overrides', () => {
    const settings = resolveE2eSettings({ RETAILPULSE_FRONTEND_PORT: '6001', RETAILPULSE_API_PORT: '6002' });

    expect([settings.frontendPort, settings.apiPort]).toEqual([6001, 6002]);
  });

  it('reuses a server only when RETAILPULSE_E2E_REUSE is exactly "true"', () => {
    expect(resolveE2eSettings({ RETAILPULSE_E2E_REUSE: 'true' }).reuseExistingServer).toBe(true);
    expect(resolveE2eSettings({ RETAILPULSE_E2E_REUSE: '1' }).reuseExistingServer).toBe(false);
    expect(resolveE2eSettings({ RETAILPULSE_E2E_REUSE: 'false' }).reuseExistingServer).toBe(false);
  });

  it('ignores the old isolation switch and CI when deciding to reuse', () => {
    expect(resolveE2eSettings({ RETAILPULSE_E2E_ISOLATED: 'false' }).reuseExistingServer).toBe(false);
    expect(resolveE2eSettings({ CI: '' }).reuseExistingServer).toBe(false);
  });

  it('rejects invalid or identical ports', () => {
    expect(() => resolveE2eSettings({ RETAILPULSE_API_PORT: 'abc' })).toThrow('RETAILPULSE_API_PORT');
    expect(() => resolveE2eSettings({ RETAILPULSE_FRONTEND_PORT: '70000' })).toThrow('RETAILPULSE_FRONTEND_PORT');
    expect(() => resolveE2eSettings({ RETAILPULSE_FRONTEND_PORT: '5800', RETAILPULSE_API_PORT: '5800' })).toThrow(
      'different E2E ports',
    );
  });

  it('gives the exported Playwright config the isolated ports, no reuse and its own database', async () => {
    for (const name of [
      'RETAILPULSE_FRONTEND_PORT',
      'RETAILPULSE_API_PORT',
      'RETAILPULSE_E2E_REUSE',
      'RETAILPULSE_DB_PATH',
    ]) {
      vi.stubEnv(name, undefined);
    }
    const { default: config } = await import('../playwright.config');
    const [api, frontend] = Array.isArray(config.webServer) ? config.webServer : [];

    expect(config.use?.baseURL).toBe('http://localhost:5703');
    expect(api?.url).toBe('http://127.0.0.1:5704/api/v1/health');
    expect(api?.reuseExistingServer).toBe(false);
    expect(frontend?.reuseExistingServer).toBe(false);
    expect(api?.env?.RETAILPULSE_DB_PATH).toBe(':memory:');
    // The demo profiles are seeded with a generated per-run passphrase, never a fixed string in the repository.
    expect(api?.env?.RETAILPULSE_DEMO_PASSPHRASE).toMatch(/^[\w-]{20,}$/);
  });
});
