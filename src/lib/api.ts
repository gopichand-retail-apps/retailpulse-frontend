import { z } from 'zod';
import { resolveApiBaseUrl } from '../config';
import bundledModelJson from '../../public/retailpulse-model.json';
import { copy, nestedCopy } from './presentation';
import { getAccessToken, reportSessionRejected } from './session';
import {
  activityListSchema,
  alertSchema,
  alertsSchema,
  dashboardSchema,
  productDetailSchema,
  productsSchema,
  contentModelSchema,
  healthSchema,
  meSchema,
  signInResultSchema,
  storeDetailSchema,
  storesSchema,
  toPublicModel,
} from './api-schemas';
import type {
  ActivityEvent,
  AlertRule,
  DashboardData,
  ProductSummary,
  PublicModel,
  SalesFilters,
  StoreSummary,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly requestId: string | null;
  readonly code: string | null;

  constructor(message: string, status: number, requestId: string | null = null, code: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
    this.code = code;
  }
}

const errorCopyByCode: Readonly<Record<string, string>> = {
  ORIGIN_NOT_ALLOWED: 'originNotAllowed',
  HOST_NOT_ALLOWED: 'hostNotAllowed',
  AUTH_REQUIRED: 'authRequired',
  SESSION_EXPIRED: 'sessionExpired',
  SIGN_IN_FAILED: 'signInFailed',
  SIGN_IN_THROTTLED: 'signInThrottled',
  NO_PROFILES_CONFIGURED: 'noProfilesConfigured',
  INVALID_SIGN_IN: 'invalidRequest',
  FORBIDDEN: 'forbidden',
  INVALID_RANGE: 'invalidRequest',
  INVALID_CATEGORY: 'invalidRequest',
  INVALID_SORT: 'invalidRequest',
  INVALID_ALERT: 'invalidRequest',
  IDEMPOTENCY_KEY_REQUIRED: 'invalidRequest',
  INVALID_JSON: 'invalidRequest',
  PAYLOAD_TOO_LARGE: 'invalidRequest',
  STORE_NOT_FOUND: 'notFound',
  PRODUCT_NOT_FOUND: 'notFound',
  ALERT_NOT_FOUND: 'notFound',
  NOT_FOUND: 'notFound',
  SAMPLE_SALES_DISABLED: 'sampleSalesDisabled',
  INTERNAL_ERROR: 'server',
};

function apiErrorCopy(model: PublicModel, code: string): string {
  return nestedCopy(model, 'errors', errorCopyByCode[code] ?? 'server');
}

function buildUrl(model: PublicModel, path: string, filters?: SalesFilters): URL {
  const url = new URL(`${model.app.apiBaseUrl}${path}`);
  if (filters) {
    url.searchParams.set('days', String(filters.days));
    if (filters.storeId) url.searchParams.set('storeId', filters.storeId);
    if (filters.category) url.searchParams.set('category', filters.category);
  }
  return url;
}

interface RequestOptions {
  filters?: SalesFilters;
  signal?: AbortSignal;
  method?: string;
  headers?: HeadersInit;
  body?: string;
  /** Sign-in is the one call that never carries a token. */
  anonymous?: boolean;
}

/** The bearer header for the current session, and the token it names, so a late reply can be matched to it. */
function authorization(anonymous = false): { token: string | null; headers: Record<string, string> } {
  const token = anonymous ? null : getAccessToken();
  return { token, headers: token ? { Authorization: `Bearer ${token}` } : {} };
}

/** The stable code of an error reply; `null` when the body is not JSON at all. */
async function readErrorCode(response: Response): Promise<string | null> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
  const parsed = z.object({ error: z.object({ code: z.string().min(1) }) }).safeParse(payload);
  return parsed.success ? parsed.data.error.code : 'UNKNOWN_API_ERROR';
}

/** A 401 on a request that carried the current token ends that session; any other 401 is just an error. */
function refuse(model: PublicModel, response: Response, code: string | null, token: string | null): ApiError {
  const requestId = response.headers.get('x-request-id');
  if (code === null) return new ApiError(copy(model, 'apiRequestError'), response.status, requestId);
  if (response.status === 401 && token !== null && (code === 'AUTH_REQUIRED' || code === 'SESSION_EXPIRED')) {
    reportSessionRejected(token, code);
  }
  return new ApiError(apiErrorCopy(model, code), response.status, requestId, code);
}

async function requestData<T extends z.ZodType>(
  model: PublicModel,
  path: string,
  schema: T,
  options: RequestOptions = {},
): Promise<z.infer<T>> {
  const { token, headers } = authorization(options.anonymous);
  const response = await fetch(buildUrl(model, path, options.filters), {
    method: options.method ?? 'GET',
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
    body: options.body,
    signal: options.signal,
  });
  if (!response.ok) throw refuse(model, response, await readErrorCode(response), token);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(copy(model, 'apiRequestError'), response.status, response.headers.get('x-request-id'));
  }
  const responseData = typeof payload === 'object' && payload !== null && 'data' in payload ? payload.data : undefined;
  const parsedData = schema.safeParse(responseData);
  if (!parsedData.success) {
    throw new ApiError(copy(model, 'apiRequestError'), response.status, response.headers.get('x-request-id'));
  }
  return parsedData.data;
}

export async function loadModel(signal?: AbortSignal): Promise<PublicModel> {
  const response = await fetch('/retailpulse-model.json', {
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new ApiError('', response.status);
  const payload: unknown = await response.json();
  const parsed = contentModelSchema.safeParse(payload);
  if (!parsed.success) throw new ApiError('', response.status);
  const apiBaseUrl = resolveApiBaseUrl(parsed.data.data.app.apiBaseUrl, import.meta.env.VITE_RETAILPULSE_API_BASE_URL);
  return toPublicModel(parsed.data, apiBaseUrl);
}

/**
 * The content model that shipped with this build: the last copy known to be valid. It is used only when the
 * fetched model cannot be loaded, so the screen still has its text. It is checked by the same schema (and by a
 * test), and a build that carries an invalid one fails loudly here instead of at a user's screen.
 */
export function loadBundledModel(): PublicModel {
  const parsed = contentModelSchema.parse(bundledModelJson);
  return toPublicModel(
    parsed,
    resolveApiBaseUrl(parsed.data.app.apiBaseUrl, import.meta.env.VITE_RETAILPULSE_API_BASE_URL),
  );
}

export function getHealth(model: PublicModel, signal?: AbortSignal) {
  return requestData(model, '/health', healthSchema, { signal });
}

export function signIn(model: PublicModel, credentials: { profileId: string; passphrase: string }) {
  return requestData(model, '/session', signInResultSchema, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
    anonymous: true,
  });
}

export function getMe(model: PublicModel, signal?: AbortSignal) {
  return requestData(model, '/me', meSchema, { signal });
}

/** Revokes the current session on the server. The caller discards the token whether or not this succeeds. */
export async function signOut(model: PublicModel): Promise<void> {
  const { token, headers } = authorization();
  const response = await fetch(buildUrl(model, '/session'), { method: 'DELETE', headers });
  if (response.status === 204) return;
  throw refuse(model, response, await readErrorCode(response), token);
}

export function getDashboard(model: PublicModel, filters: SalesFilters, signal?: AbortSignal) {
  return requestData(model, '/dashboard', dashboardSchema, { filters, signal });
}

export function getStores(model: PublicModel, filters: SalesFilters, signal?: AbortSignal) {
  return requestData(model, '/stores', storesSchema, { filters, signal });
}

export function getStore(model: PublicModel, storeId: string, filters: SalesFilters, signal?: AbortSignal) {
  return requestData(model, `/stores/${encodeURIComponent(storeId)}`, storeDetailSchema, { filters, signal });
}

export function getProducts(
  model: PublicModel,
  filters: SalesFilters,
  options: { search?: string; sort?: string; signal?: AbortSignal } = {},
) {
  const url = buildUrl(model, '/products', filters);
  if (options.search) url.searchParams.set('search', options.search);
  if (options.sort) url.searchParams.set('sort', options.sort);
  const apiBasePath = new URL(model.app.apiBaseUrl).pathname;
  const requestPath = `${url.pathname.slice(apiBasePath.length)}${url.search}`;
  return requestData(model, requestPath, productsSchema, {
    signal: options.signal,
  });
}

export function getProduct(model: PublicModel, productId: string, filters: SalesFilters, signal?: AbortSignal) {
  return requestData(model, `/products/${encodeURIComponent(productId)}`, productDetailSchema, { filters, signal });
}

export function getAlerts(model: PublicModel, filters: SalesFilters, signal?: AbortSignal) {
  return requestData(model, '/alerts', alertsSchema, { filters, signal });
}

export function updateAlert(model: PublicModel, alertId: string, changes: { threshold: number; enabled: boolean }) {
  return requestData(model, `/alerts/${encodeURIComponent(alertId)}`, alertSchema, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  });
}

/**
 * The caller owns the idempotency key for the whole intent (create on confirm, reuse on retry);
 * every HTTP attempt carries its own request ID.
 */
export function ingestSales(model: PublicModel, idempotencyKey: string) {
  return requestData(
    model,
    '/sales/ingest',
    z.object({
      batchNumber: z.number(),
      importedAt: z.string(),
      recordsAdded: z.number(),
      replayed: z.boolean(),
    }),
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey, 'X-Request-ID': crypto.randomUUID() },
    },
  );
}

export function getActivity(model: PublicModel, signal?: AbortSignal) {
  return requestData(model, '/activity', activityListSchema, { signal });
}

export async function exportReport(model: PublicModel, filters: SalesFilters): Promise<Blob> {
  const { token, headers } = authorization();
  const response = await fetch(buildUrl(model, '/reports/export', filters), { headers });
  if (!response.ok) {
    const code = await readErrorCode(response);
    const refusal = refuse(model, response, code, token);
    const isSessionError = response.status === 401 || response.status === 403;
    if (isSessionError) throw refusal;
    throw new ApiError(copy(model, 'exportFailure'), response.status, refusal.requestId, code);
  }
  return response.blob();
}

export type { ActivityEvent, AlertRule, DashboardData, ProductSummary, StoreSummary };
