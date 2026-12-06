import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from './App';
import { copy, nestedCopy } from './lib/presentation';
import { getAccessToken } from './lib/session';
import { model } from './test/fixtures';
import { createApiFetch, ingestAttempts, managerSubject, ownerSubject } from './test/mock-api';
import { renderSignedIn, signInThroughForm } from './test/sign-in';

const calls = (fetchMock: ReturnType<typeof createApiFetch>) =>
  fetchMock.mock.calls.map(
    ([input, init]) => `${init?.method ?? 'GET'} ${new URL(String(input), 'http://localhost').pathname}`,
  );

describe('RetailPulse sign-in and session', () => {
  beforeAll(async () => {
    await Promise.all([import('./components/OverviewView'), import('./components/ProductsView')]);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('shows the sign-in form to an anonymous visitor and requests no workspace data', async () => {
    const fetchMock = createApiFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: copy(model, 'signInTitle') })).toBeVisible();
    await screen.findByLabelText(copy(model, 'signInPassphrase'));
    expect(calls(fetchMock).filter((call) => !call.endsWith('/health') && !call.endsWith('.json'))).toEqual([]);
    expect(getAccessToken()).toBeNull();
  });

  it('names the signed-in subject from the server, not from model copy', async () => {
    vi.stubGlobal('fetch', createApiFetch({ subject: { ...ownerSubject, name: 'Avery Stone' } }));

    await renderSignedIn();

    expect(await screen.findByText(/Avery Stone/, { selector: '.page-eyebrow' })).toBeVisible();
    expect(within(document.querySelector<HTMLElement>('.profile-row')!).getByText('Avery Stone')).toBeVisible();
    expect(screen.getByText(copy(model, 'roleOwner'))).toBeVisible();
  });

  it('explains a refused sign-in, keeps the profile and stays signed out', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', createApiFetch());
    render(<App />);

    await signInThroughForm(user, 'owner-demo', 'not the passphrase');

    expect(await screen.findByRole('alert')).toHaveTextContent(nestedCopy(model, 'errors', 'signInFailed'));
    expect(screen.getByLabelText(copy(model, 'signInProfile'))).toHaveValue('owner-demo');
    expect(screen.queryByRole('button', { name: copy(model, 'signOut') })).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('shows the no-profiles state with the command to run when the API has no profiles', async () => {
    vi.stubGlobal('fetch', createApiFetch({ profilesConfigured: false }));
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: copy(model, 'noProfilesTitle') })).toBeVisible();
    expect(screen.getByText(copy(model, 'noProfilesCommand'))).toBeVisible();
    expect(screen.queryByLabelText(copy(model, 'signInPassphrase'))).toBeNull();
  });

  it('offers a retry when the API cannot be reached and recovers once it can', async () => {
    const behavior = { failHealth: true };
    vi.stubGlobal('fetch', createApiFetch(behavior));
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(copy(model, 'signInUnavailable'))).toBeVisible();
    behavior.failHealth = false;
    await user.click(screen.getByRole('button', { name: copy(model, 'signInRetry') }));

    expect(await screen.findByLabelText(copy(model, 'signInPassphrase'))).toBeVisible();
  });

  it('returns to sign-in on a 401 and keeps the filters, view and search for the same person', async () => {
    const behavior = { sessionExpired: false };
    vi.stubGlobal('fetch', createApiFetch(behavior));
    const { user } = await renderSignedIn();
    await screen.findByRole('heading', { name: 'Sales overview', level: 1 });
    await user.selectOptions(screen.getByLabelText(copy(model, 'reportingPeriod')), model.filters.ranges[0]!.id);
    await user.selectOptions(
      screen.getByRole('combobox', { name: copy(model, 'categoryFilter') }),
      model.filters.categories[0]!.id,
    );
    await user.click(screen.getByRole('button', { name: 'Products' }));
    await user.type(await screen.findByRole('searchbox'), 'tote');

    behavior.sessionExpired = true;
    await user.click(screen.getByRole('button', { name: copy(model, 'refresh') }));
    expect(await screen.findByText(copy(model, 'signInSessionEnded'))).toBeVisible();
    expect(getAccessToken()).toBeNull();
    expect(screen.queryByRole('heading', { name: copy(model, 'productsTitle'), level: 1 })).toBeNull();

    behavior.sessionExpired = false;
    await signInThroughForm(user);
    expect(await screen.findByRole('heading', { name: copy(model, 'productsTitle'), level: 1 })).toBeVisible();
    expect(screen.getByRole('searchbox')).toHaveValue('tote');
    expect(screen.getByRole('combobox', { name: copy(model, 'categoryFilter') })).toHaveValue(
      model.filters.categories[0]!.id,
    );
  });

  it('starts from clean filters when a different person signs in after a 401', async () => {
    const behavior: { sessionExpired: boolean; subject?: typeof ownerSubject } = { sessionExpired: false };
    vi.stubGlobal('fetch', createApiFetch(behavior));
    const { user } = await renderSignedIn();
    await screen.findByRole('heading', { name: 'Sales overview', level: 1 });
    await user.click(screen.getByRole('button', { name: 'Products' }));
    await user.type(await screen.findByRole('searchbox'), 'tote');

    behavior.sessionExpired = true;
    await user.click(screen.getByRole('button', { name: copy(model, 'refresh') }));
    await screen.findByLabelText(copy(model, 'signInPassphrase'));
    behavior.sessionExpired = false;
    behavior.subject = managerSubject;
    await signInThroughForm(user, 'manager-harbor');

    expect(await screen.findByRole('heading', { name: 'Sales overview', level: 1 })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Products' }));
    expect(await screen.findByRole('searchbox')).toHaveValue('');
  });

  it('discards the pending ingest intent key on sign-out, so the next person starts a new one', async () => {
    const fetchMock = createApiFetch({ ingestOutcomes: ['network', 'ok'] });
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await renderSignedIn();
    await screen.findByRole('heading', { name: 'Sales overview', level: 1 });
    await user.click(screen.getByRole('button', { name: copy(model, 'ingest') }));
    expect(await screen.findByText(copy(model, 'ingestAwaiting'))).toBeVisible();

    await user.click(screen.getByRole('button', { name: copy(model, 'signOut') }));
    await signInThroughForm(user);
    await screen.findByRole('heading', { name: 'Sales overview', level: 1 });
    expect(screen.queryByText(copy(model, 'ingestAwaiting'))).toBeNull();
    await user.click(await screen.findByRole('button', { name: copy(model, 'ingest') }));
    await waitFor(() => expect(ingestAttempts(fetchMock)).toHaveLength(2));

    const keys = ingestAttempts(fetchMock).map((headers) => headers.get('Idempotency-Key'));
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
  });

  it('revokes the session on the server and forgets the token when signing out', async () => {
    const fetchMock = createApiFetch();
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await renderSignedIn();
    expect(getAccessToken()).not.toBeNull();

    await user.click(screen.getByRole('button', { name: copy(model, 'signOut') }));

    expect(await screen.findByLabelText(copy(model, 'signInPassphrase'))).toBeVisible();
    expect(calls(fetchMock)).toContain('DELETE /api/v1/session');
    expect(getAccessToken()).toBeNull();
  });

  it('still signs out in this browser when the server cannot be reached to revoke', async () => {
    vi.stubGlobal('fetch', createApiFetch({ failSignOut: true }));
    const { user } = await renderSignedIn();

    await user.click(screen.getByRole('button', { name: copy(model, 'signOut') }));

    expect(await screen.findByLabelText(copy(model, 'signInPassphrase'))).toBeVisible();
    expect(getAccessToken()).toBeNull();
  });

  it('gives a manager read-only alerts, no ingest and no stock figures', async () => {
    vi.stubGlobal('fetch', createApiFetch({ subject: managerSubject }));
    const { user } = await renderSignedIn('manager-harbor');
    await screen.findByRole('heading', { name: 'Sales overview', level: 1 });

    expect(screen.getByText(copy(model, 'roleManager'))).toBeVisible();
    expect(screen.getByRole('button', { name: copy(model, 'ingest') })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /^Alerts/ }));
    expect(await screen.findByText(copy(model, 'alertsReadOnly'))).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Save threshold/ })).toBeNull();
  });
});
