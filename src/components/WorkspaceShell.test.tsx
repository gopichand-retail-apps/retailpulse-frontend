import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../lib/presentation';
import { dashboard, model } from '../test/fixtures';
import { ownerSubject } from '../test/mock-api';
import { WorkspaceShell } from './WorkspaceShell';

function setDrawerLayout(isDrawer: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: isDrawer && query.includes('max-width'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <WorkspaceShell
      model={model}
      subject={ownerSubject}
      activeView="overview"
      navigationOpen={open}
      offline={false}
      apiReady
      alerts={[]}
      theme="light"
      lastUpdated={null}
      dataLoading={false}
      productsLoading={false}
      busyAction={null}
      ingestUnconfirmed={false}
      dashboard={dashboard}
      storeOptions={[]}
      rangeId=""
      storeFilter=""
      categoryFilter=""
      notice={null}
      loadError={null}
      productError={null}
      onNavigate={() => setOpen(false)}
      onNavigationClose={() => setOpen(false)}
      onNavigationToggle={() => setOpen((isOpen) => !isOpen)}
      onThemeChange={vi.fn()}
      onRefresh={vi.fn()}
      onAddSales={vi.fn()}
      onDownloadReport={vi.fn()}
      onSignOut={vi.fn()}
      onRangeChange={vi.fn()}
      onStoreFilterChange={vi.fn()}
      onCategoryFilterChange={vi.fn()}
    >
      <p>content</p>
    </WorkspaceShell>
  );
}

const menuButton = () => screen.getByRole('button', { name: copy(model, 'openNavigation') });
const drawer = () => document.querySelector<HTMLElement>('.sidebar')!;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('navigation drawer (RP-R3)', () => {
  it('makes the closed drawer inert so its links cannot be reached while it is off-canvas', () => {
    setDrawerLayout(true);
    render(<Harness />);

    expect(drawer()).toHaveAttribute('inert');
  });

  it('opens with focus inside the drawer and no longer inert', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(menuButton());

    expect(drawer()).not.toHaveAttribute('inert');
    expect(drawer().contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('navigation', { name: copy(model, 'primaryNavigation') })).toBeVisible();
  });

  it('closes on Escape and returns focus to the menu button', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());

    await user.keyboard('{Escape}');

    expect(drawer()).toHaveAttribute('inert');
    expect(menuButton()).toHaveFocus();
  });

  it('closes from the scrim and returns focus to the menu button', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());

    await user.click(document.querySelector<HTMLElement>('.navigation-scrim')!);

    expect(drawer()).toHaveAttribute('inert');
    expect(document.querySelector('.navigation-scrim')).toBeNull();
    expect(menuButton()).toHaveFocus();
  });

  it('returns focus to the menu button after a destination is chosen', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());

    await user.click(screen.getByRole('button', { name: 'Products' }));

    expect(menuButton()).toHaveFocus();
  });

  it('makes the rest of the workspace inert while the drawer is open, and only then (RP-D1)', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);
    const background = () => document.querySelector<HTMLElement>('.workspace-main')!;

    expect(background()).not.toHaveAttribute('inert');
    await user.click(menuButton());
    expect(background()).toHaveAttribute('inert');
    expect(drawer()).not.toHaveAttribute('inert');

    await user.keyboard('{Escape}');
    expect(background()).not.toHaveAttribute('inert');
  });

  it('keeps the scrim out of the tab order so Tab cannot leave the drawer for it (RP-D1)', async () => {
    setDrawerLayout(true);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());

    expect(document.querySelector('.navigation-scrim')).toHaveAttribute('tabindex', '-1');
  });

  it('leaves the workspace interactive in the wide layout (RP-D1)', async () => {
    setDrawerLayout(false);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());

    expect(document.querySelector('.workspace-main')).not.toHaveAttribute('inert');
  });

  it('leaves the sidebar alone in the wide layout', async () => {
    setDrawerLayout(false);
    const user = userEvent.setup();
    render(<Harness />);

    expect(drawer()).not.toHaveAttribute('inert');
    expect(screen.getByRole('navigation', { name: copy(model, 'primaryNavigation') })).toBeVisible();
    await user.click(menuButton());
    await user.keyboard('{Escape}');
    expect(drawer()).not.toHaveAttribute('inert');
  });
});
