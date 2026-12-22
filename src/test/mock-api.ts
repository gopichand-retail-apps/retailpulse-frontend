import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { DashboardData, Subject } from '../lib/types';
import { activity, alert, contentModel, dashboard, product, store, storeDetail } from './fixtures';

export type IngestOutcome = 'network' | 'server' | 'disabled' | 'unreadable' | 'ok';

export const ownerSubject: Subject = {
  id: 'owner-demo',
  name: 'Demo owner',
  role: 'owner',
  storeIds: ['store-harbor', 'store-uptown'],
  capabilities: { stock: true, alertEdit: true, ingest: true },
};

export const managerSubject: Subject = {
  id: 'manager-harbor',
  name: 'Demo manager, Harbor',
  role: 'manager',
  storeIds: ['store-harbor'],
  capabilities: { stock: false, alertEdit: false, ingest: false },
};

export const demoPassphrase = 'synthetic test passphrase';
const sessionTimes = { expiresAt: '2026-12-06T18:00:00.000Z', idleExpiresAt: '2026-12-06T10:30:00.000Z' };

export type ModelFailure = 'server' | 'not-json' | 'invalid' | 'network';

export interface ApiBehavior {
  /** How the content model request fails. Tests clear it on a live behavior object to let a retry succeed. */
  modelFailure?: ModelFailure;
  /** Who the sign-in produces. Defaults to the owner. */
  subject?: Subject;
  /** Every data request answers 401 SESSION_EXPIRED while this is true. Tests flip it on a live behavior object. */
  sessionExpired?: boolean;
  profilesConfigured?: boolean;
  failHealth?: boolean;
  failSignOut?: boolean;
  model?: typeof contentModel;
  dashboard?: DashboardData;
  ingestOutcomes?: IngestOutcome[];
  failDashboardOnce?: boolean;
  failProductListOnce?: boolean;
  failStoreDetail?: boolean;
  failProductDetail?: boolean;
  failAlertSave?: boolean;
  failIngest?: boolean;
  failExport?: boolean;
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data, requestId: 'app-test-request' }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': 'app-test-request',
    },
  });
}

export function errorResponse(code = 'INTERNAL_ERROR', status = 500): Response {
  return new Response(
    JSON.stringify({
      error: {
        code,
        message: 'private database details',
        requestId: 'app-test-error',
      },
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': 'app-test-error',
      },
    },
  );
}

export function firstButton(name: string): HTMLElement {
  const button = screen.getAllByRole('button', { name })[0];
  if (!button) throw new Error(`Expected button: ${name}`);
  return button;
}

interface MockRequestState {
  dashboardRequests: number;
  productListRequests: number;
  signIns: number;
  signOuts: number;
}

interface MockRequestContext {
  url: URL;
  body: string | undefined;
  behavior: ApiBehavior;
  state: MockRequestState;
}

const mockApiRoutes: Array<{
  method: string;
  matches: (url: URL) => boolean;
  respond: (context: MockRequestContext) => Response;
}> = [
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/health'),
    respond: ({ behavior }) =>
      behavior.failHealth
        ? errorResponse()
        : jsonResponse({
            status: 'ok',
            service: 'retailpulse-api',
            storage: 'sqlite',
            application: 'RetailPulse',
            profilesConfigured: behavior.profilesConfigured ?? true,
          }),
  },
  {
    method: 'POST',
    matches: (url) => url.pathname.endsWith('/session'),
    respond: ({ behavior, body, state }) => {
      state.signIns += 1;
      const credentials = JSON.parse(body ?? '{}') as { profileId?: string; passphrase?: string };
      if (credentials.passphrase !== demoPassphrase) return errorResponse('SIGN_IN_FAILED', 401);
      const subject = behavior.subject ?? ownerSubject;
      return jsonResponse({ accessToken: `token-${state.signIns}`.padEnd(43, 'x'), ...sessionTimes, subject }, 201);
    },
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/me'),
    respond: ({ behavior }) => jsonResponse({ subject: behavior.subject ?? ownerSubject, ...sessionTimes }),
  },
  {
    method: 'DELETE',
    matches: (url) => url.pathname.endsWith('/session'),
    respond: ({ behavior, state }) => {
      state.signOuts += 1;
      return behavior.failSignOut ? errorResponse() : new Response(null, { status: 204 });
    },
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/dashboard'),
    respond: ({ behavior, state }) => {
      state.dashboardRequests += 1;
      return behavior.failDashboardOnce && state.dashboardRequests === 1
        ? errorResponse()
        : jsonResponse(behavior.dashboard ?? dashboard);
    },
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/stores'),
    respond: () => jsonResponse([store]),
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.includes('/stores/'),
    respond: ({ behavior }) =>
      behavior.failStoreDetail ? errorResponse('STORE_NOT_FOUND', 404) : jsonResponse(storeDetail),
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/products'),
    respond: ({ behavior, state }) => {
      state.productListRequests += 1;
      return behavior.failProductListOnce && state.productListRequests === 1
        ? errorResponse()
        : jsonResponse([product]);
    },
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.includes('/products/'),
    respond: ({ behavior }) =>
      behavior.failProductDetail ? errorResponse('PRODUCT_NOT_FOUND', 404) : jsonResponse(product),
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/alerts'),
    respond: () => jsonResponse([alert]),
  },
  {
    method: 'PATCH',
    matches: (url) => url.pathname.includes('/alerts/'),
    respond: ({ behavior }) =>
      behavior.failAlertSave ? errorResponse() : jsonResponse({ ...alert, threshold: -20, enabled: false }),
  },
  {
    method: 'POST',
    matches: (url) => url.pathname.endsWith('/sales/ingest'),
    respond: ({ behavior }) =>
      behavior.failIngest
        ? errorResponse()
        : jsonResponse({
            batchNumber: 1,
            importedAt: '2026-11-01T12:30:00.000Z',
            recordsAdded: 12,
            replayed: false,
          }),
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/activity'),
    respond: () => jsonResponse(activity),
  },
  {
    method: 'GET',
    matches: (url) => url.pathname.endsWith('/reports/export'),
    respond: ({ behavior }) => (behavior.failExport ? errorResponse() : new Response('report,csv', { status: 200 })),
  },
];

const isIngest = (url: string) => url.endsWith('/sales/ingest');

export function scriptedIngest(outcome: IngestOutcome | undefined): Response {
  if (outcome === 'network') throw new TypeError('Failed to fetch');
  if (outcome === 'server') return errorResponse();
  if (outcome === 'disabled') return errorResponse('SAMPLE_SALES_DISABLED', 409);
  if (outcome === 'unreadable') return jsonResponse({ unexpected: true });
  return jsonResponse({ batchNumber: 1, importedAt: '2026-11-01T12:30:00.000Z', recordsAdded: 12, replayed: false });
}

export function ingestAttempts(fetchMock: ReturnType<typeof createApiFetch>): Headers[] {
  return fetchMock.mock.calls
    .filter(([input, init]) => init?.method === 'POST' && isIngest(String(input)))
    .map(([, init]) => new Headers(init?.headers));
}

function modelFailureResponse(failure: ModelFailure | undefined): Response | null {
  if (failure === 'network') throw new TypeError('Failed to fetch');
  if (failure === 'server') return new Response('upstream error', { status: 500 });
  if (failure === 'not-json') return new Response('<html>maintenance</html>', { status: 200 });
  if (failure === 'invalid') return new Response(JSON.stringify({ version: 99, appId: 'other' }), { status: 200 });
  return null;
}

function isDataRequest(url: URL): boolean {
  return !/\/(health|session)$/.test(url.pathname);
}

export function createApiFetch(behavior: ApiBehavior = {}) {
  const state = { dashboardRequests: 0, productListRequests: 0, signIns: 0, signOuts: 0 };
  return vi.fn<typeof fetch>(async (input, init) => {
    const requestUrl = String(input);
    if (requestUrl === '/retailpulse-model.json') {
      const failure = modelFailureResponse(behavior.modelFailure);
      if (failure) return failure;
      return new Response(JSON.stringify(behavior.model ?? contentModel), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(requestUrl);
    const method = init?.method ?? 'GET';
    if (method === 'POST' && isIngest(requestUrl) && behavior.ingestOutcomes) {
      return scriptedIngest(behavior.ingestOutcomes.shift());
    }
    if (behavior.sessionExpired && isDataRequest(url)) return errorResponse('SESSION_EXPIRED', 401);
    const route = mockApiRoutes.find((candidate) => candidate.method === method && candidate.matches(url));
    const body = typeof init?.body === 'string' ? init.body : undefined;
    return route ? route.respond({ url, body, behavior, state }) : errorResponse('NOT_FOUND', 404);
  });
}

export function installDownloadStubs(): () => void {
  const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:retailpulse-test'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  return () => {
    if (createDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', createDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (revokeDescriptor) {
      Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  };
}
