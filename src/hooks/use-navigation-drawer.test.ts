import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNavigationDrawer } from './use-navigation-drawer';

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

afterEach(() => vi.unstubAllGlobals());

describe('useNavigationDrawer (RP-D1)', () => {
  it('makes the background inert only while the drawer is open in the drawer layout', () => {
    setDrawerLayout(true);
    const { result, rerender } = renderHook(({ open }) => useNavigationDrawer(open, vi.fn()), {
      initialProps: { open: false },
    });
    expect(result.current.backgroundInert).toBe(false);
    expect(result.current.drawerInert).toBe(true);

    rerender({ open: true });
    expect(result.current.backgroundInert).toBe(true);
    expect(result.current.drawerInert).toBe(false);

    rerender({ open: false });
    expect(result.current.backgroundInert).toBe(false);
  });

  it('never makes the background inert in the wide layout', () => {
    setDrawerLayout(false);
    const { result } = renderHook(() => useNavigationDrawer(true, vi.fn()));
    expect(result.current.backgroundInert).toBe(false);
    expect(result.current.drawerInert).toBe(false);
  });

  it('still closes on Escape while the background is inert', () => {
    setDrawerLayout(true);
    const onClose = vi.fn();
    renderHook(() => useNavigationDrawer(true, onClose));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
