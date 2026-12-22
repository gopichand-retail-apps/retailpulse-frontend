import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, exportReport, getDashboard, getHealth, getMe, getProducts, signIn, signOut } from './api';
import { nestedCopy } from './presentation';
import { getAccessToken, onSessionRejected, setAccessToken } from './session';
import { dashboard, model, product } from '../test/fixtures';

const subject = {
  id: 'manager-harbor',
  name: 'Demo manager, Harbor',
  role: 'manager',
  storeIds: ['store-harbor'],
  capabilities: { stock: false, alertEdit: false, ingest: false },
};
const filters = { days: 30 };
const sessionTimes = { expiresAt: '2026-12-06T18:00:00.000Z', idleExpiresAt: '2026-12-06T10:30:00.000Z' };

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status, headers: { 'Content-Type': 'application/json' } });
}

function errorResponse(code: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message: 'private backend detail', requestId: 'r-1' } }), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'r-1' },
  });
}

function sentHeaders(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, call = 0): Headers {
  return new Headers(fetchMock.mock.calls[call]?.[1]?.headers);
}

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('authenticated API requests', () => {
  it('attach the bearer token to reads, writes and exports, and nothing when signed out', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => jsonResponse([product]))
      .mockResolvedValueOnce(jsonResponse([product]))
      .mockResolvedValueOnce(new Response('csv', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await getProducts(model, filters);
    expect(sentHeaders(fetchMock).has('Authorization')).toBe(false);

    setAccessToken('token-a');
    await exportReport(model, filters);
    expect(sentHeaders(fetchMock, 1).get('Authorization')).toBe('Bearer token-a');
    await getProducts(model, filters);
    expect(sentHeaders(fetchMock, 2).get('Authorization')).toBe('Bearer token-a');
  });

  it('report a 401 for the token they used, with a code the screen can map to model copy', async () => {
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);
    setAccessToken('token-a');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(errorResponse('SESSION_EXPIRED', 401)));

    await expect(getDashboard(model, filters)).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'SESSION_EXPIRED',
      message: nestedCopy(model, 'errors', 'sessionExpired'),
    });
    expect(rejected).toHaveBeenCalledWith('SESSION_EXPIRED');
    expect(getAccessToken()).toBeNull();
    stop();
  });

  it('do not let a late 401 from an earlier session end the current one', async () => {
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);
    setAccessToken('token-a');
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockReturnValue(new Promise<Response>((resolve) => (answer = resolve))),
    );

    const pending = getDashboard(model, filters);
    setAccessToken('token-b');
    answer(errorResponse('SESSION_EXPIRED', 401));

    await expect(pending).rejects.toBeInstanceOf(ApiError);
    expect(rejected).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('token-b');
    stop();
  });

  it('treat an unauthenticated read the same way, and a role refusal as a plain error', async () => {
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);
    setAccessToken('token-a');
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(errorResponse('FORBIDDEN', 403))
      .mockResolvedValueOnce(errorResponse('AUTH_REQUIRED', 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getProducts(model, filters)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: nestedCopy(model, 'errors', 'forbidden'),
    });
    expect(rejected).not.toHaveBeenCalled();
    await expect(getProducts(model, filters)).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(rejected).toHaveBeenCalledWith('AUTH_REQUIRED');
    stop();
  });

  it('report a rejected export and map it without exposing backend text', async () => {
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);
    setAccessToken('token-a');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(errorResponse('SESSION_EXPIRED', 401)));

    await expect(exportReport(model, filters)).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    expect(rejected).toHaveBeenCalledWith('SESSION_EXPIRED');
    stop();
  });

  it('accept an unavailable stock figure instead of a number', async () => {
    setAccessToken('token-a');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([{ ...product, stockOnHand: null }])));

    const [first] = await getProducts(model, filters);

    expect(first?.stockOnHand).toBeNull();
  });

  it('keep rejecting a stock figure that is missing altogether', async () => {
    setAccessToken('token-a');
    const { stockOnHand, ...withoutStock } = product;
    expect(stockOnHand).toBeDefined();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([withoutStock])));

    await expect(getProducts(model, filters)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('sign-in, sign-out and the signed-in subject', () => {
  it('signs in with the typed credentials, without a token, and returns the subject', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ accessToken: 'a'.repeat(43), ...sessionTimes, subject }, 201));
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('stale-token');

    const session = await signIn(model, { profileId: 'manager-harbor', passphrase: 'typed passphrase' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${model.app.apiBaseUrl}/session`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ profileId: 'manager-harbor', passphrase: 'typed passphrase' });
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(session.subject).toEqual(subject);
    expect(session.accessToken).toBe('a'.repeat(43));
  });

  it('maps a failed sign-in to model copy and does not treat it as an expired session', async () => {
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(errorResponse('SIGN_IN_FAILED', 401)));

    await expect(signIn(model, { profileId: 'x', passphrase: 'y' })).rejects.toMatchObject({
      status: 401,
      code: 'SIGN_IN_FAILED',
      message: nestedCopy(model, 'errors', 'signInFailed'),
    });
    expect(rejected).not.toHaveBeenCalled();
    stop();
  });

  it('reads the subject with GET /me and revokes with DELETE /session', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ subject, ...sessionTimes }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('token-a');

    expect((await getMe(model)).subject).toEqual(subject);
    await expect(signOut(model)).resolves.toBeUndefined();

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${model.app.apiBaseUrl}/me`);
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('DELETE');
    expect(sentHeaders(fetchMock, 1).get('Authorization')).toBe('Bearer token-a');
  });

  it('refuses a sign-out reply that is neither empty nor a refusal', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response('boom', { status: 500 })));
    setAccessToken('token-a');

    await expect(signOut(model)).rejects.toBeInstanceOf(ApiError);
  });

  it('refuses a sign-in reply that is not a session', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ accessToken: 'short' }, 201)));

    await expect(signIn(model, { profileId: 'x', passphrase: 'y' })).rejects.toBeInstanceOf(ApiError);
  });

  it('reads whether profiles exist from the public health check', async () => {
    const health = { status: 'ok', service: 'retailpulse-api', storage: 'sqlite', application: 'RetailPulse' };
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ ...health, profilesConfigured: false }))
        .mockResolvedValueOnce(jsonResponse(health)),
    );

    expect((await getHealth(model)).profilesConfigured).toBe(false);
    await expect(getHealth(model)).rejects.toBeInstanceOf(ApiError);
  });

  it('keeps the dashboard contract intact for a signed-in read', async () => {
    setAccessToken('token-a');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(dashboard)));

    expect((await getDashboard(model, filters)).metrics.revenueCents).toBe(dashboard.metrics.revenueCents);
  });
});
