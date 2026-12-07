import { useCallback, useState } from 'react';
import type { WorkspaceView } from '../lib/types';

export interface WorkspaceViewState {
  activeView: WorkspaceView;
  rangeId: string;
  storeFilter: string;
  categoryFilter: string;
  search: string;
  sort: string;
  selectedStoreId: string | null;
  selectedProductId: string | null;
}

const initialView: WorkspaceViewState = {
  activeView: 'overview',
  rangeId: '',
  storeFilter: '',
  categoryFilter: '',
  search: '',
  sort: 'revenue',
  selectedStoreId: null,
  selectedProductId: null,
};

/**
 * What the person is looking at: view, filters, search and selection. It lives above the signed-in workspace so a
 * 401 that returns to the sign-in screen does not lose it; it is reset when someone else signs in.
 */
export function useWorkspaceView() {
  const [view, setView] = useState<WorkspaceViewState>(initialView);
  const update = useCallback(
    (changes: Partial<WorkspaceViewState>) => setView((current) => ({ ...current, ...changes })),
    [],
  );
  const reset = useCallback(() => setView(initialView), []);
  return { view, update, reset };
}
