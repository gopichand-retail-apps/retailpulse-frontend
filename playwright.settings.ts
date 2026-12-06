/**
 * Settings shared by both Playwright configs. The defaults are the isolated test ports 5703 and 5704, never the
 * ports of a running local app (5701 and 5702), and a server that is already listening is reused only when
 * RETAILPULSE_E2E_REUSE=true is set explicitly.
 */
type Environment = Record<string, string | undefined>;

export interface E2eSettings {
  frontendPort: number;
  apiPort: number;
  frontendUrl: string;
  apiUrl: string;
  reuseExistingServer: boolean;
}

const defaultFrontendPort = 5703;
const defaultApiPort = 5704;

function getPort(environment: Environment, name: string, defaultPort: number): number {
  const port = Number(environment[name] ?? defaultPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a valid TCP port.`);
  }
  return port;
}

export function resolveE2eSettings(environment: Environment): E2eSettings {
  const frontendPort = getPort(environment, 'RETAILPULSE_FRONTEND_PORT', defaultFrontendPort);
  const apiPort = getPort(environment, 'RETAILPULSE_API_PORT', defaultApiPort);
  if (frontendPort === apiPort) {
    throw new Error('RetailPulse frontend and API must use different E2E ports.');
  }
  return {
    frontendPort,
    apiPort,
    frontendUrl: `http://localhost:${frontendPort}`,
    apiUrl: `http://127.0.0.1:${apiPort}`,
    reuseExistingServer: environment.RETAILPULSE_E2E_REUSE === 'true',
  };
}

/**
 * A synthetic passphrase for one test run: 24 random bytes, URL-safe. The demo API seeds its profiles with it and
 * the specs type it into the sign-in form. It is generated, never stored in the repository and never logged.
 */
export function generatePassphrase(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const text = btoa(String.fromCharCode(...bytes));
  return text.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
