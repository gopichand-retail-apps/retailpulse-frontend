import { useEffect, useRef } from 'react';
import { useMediaQuery } from './use-media-query';

/** Must match the breakpoint in App.css where the sidebar becomes an off-canvas drawer. */
const DRAWER_LAYOUT = '(max-width: 880px)';

/**
 * Keyboard behaviour for the off-canvas navigation drawer. In the drawer layout a closed drawer is inert (not
 * focusable, not read out), opening moves focus into it, and Escape, the scrim or choosing a destination close
 * it and return focus to the menu button. While it is open (the scrim makes it modal) the rest of the workspace is
 * inert, so Tab and Shift+Tab cannot reach the page behind it (WCAG 2.4.3). In the wide layout the sidebar is
 * ordinary page content and nothing is inert.
 */
export function useNavigationDrawer(open: boolean, onClose: () => void) {
  const isDrawer = useMediaQuery(DRAWER_LAYOUT);
  const drawerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!isDrawer || !open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isDrawer, open, onClose]);

  useEffect(() => {
    if (!isDrawer) {
      wasOpen.current = false;
      return;
    }
    if (open) drawerRef.current?.querySelector<HTMLElement>('nav button')?.focus();
    else if (wasOpen.current) toggleRef.current?.focus();
    wasOpen.current = open;
  }, [isDrawer, open]);

  return { drawerInert: isDrawer && !open, backgroundInert: isDrawer && open, drawerRef, toggleRef };
}
