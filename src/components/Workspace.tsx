import { useState } from 'react';
import { WorkspaceContent } from './WorkspaceContent';
import { WorkspaceShell } from './WorkspaceShell';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useWorkspaceActions } from '../hooks/use-workspace-actions';
import { useWorkspaceData } from '../hooks/use-workspace-data';
import type { useWorkspaceView } from '../hooks/use-workspace-view';
import type { PublicModel, Subject, ThemeMode, WorkspaceView } from '../lib/types';

function getSelectedDays(model: PublicModel, rangeId: string): number {
  if (!model) return 0;
  const selectedRange =
    model.filters.ranges.find((range) => range.id === rangeId) ??
    model.filters.ranges.find((range) => range.id === model.filters.defaultRangeId) ??
    model.filters.ranges[0];
  return selectedRange?.days ?? 0;
}

interface WorkspaceProps {
  model: PublicModel;
  subject: Subject;
  offline: boolean;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  viewState: ReturnType<typeof useWorkspaceView>;
  onSignOut: () => void;
}

/** Everything that exists only while someone is signed in. Unmounting it discards the pending ingest intent key. */
export function Workspace({ model, subject, offline, theme, setTheme, viewState, onSignOut }: WorkspaceProps) {
  const { view, update } = viewState;
  const { activeView, rangeId, storeFilter, categoryFilter, search, sort, selectedStoreId, selectedProductId } = view;
  const [navigationOpen, setNavigationOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);
  const days = getSelectedDays(model, rangeId);
  const data = useWorkspaceData({
    model,
    days,
    storeFilter,
    categoryFilter,
    activeView,
    selectedStoreId,
    selectedProductId,
    sort,
    debouncedSearch,
  });
  const refresh = () => data.setRefreshVersion((version) => version + 1);
  const actions = useWorkspaceActions({ model, filters: data.filters, refresh });

  const navigate = (next: WorkspaceView) => {
    update({
      activeView: next,
      selectedStoreId: next === 'stores' ? selectedStoreId : null,
      selectedProductId: next === 'products' ? selectedProductId : null,
    });
    setNavigationOpen(false);
  };

  function openStore(storeId: string) {
    update({ selectedStoreId: storeId, selectedProductId: null, activeView: 'stores' });
    setNavigationOpen(false);
  }

  function openProduct(productId: string) {
    update({ selectedProductId: productId, selectedStoreId: null, activeView: 'products' });
    setNavigationOpen(false);
  }

  return (
    <WorkspaceShell
      model={model}
      subject={subject}
      activeView={activeView}
      navigationOpen={navigationOpen}
      offline={offline}
      apiReady={data.apiReady}
      alerts={data.alerts}
      theme={theme}
      lastUpdated={data.lastUpdated}
      dataLoading={data.dataLoading}
      productsLoading={data.productsLoading}
      busyAction={actions.busyAction}
      ingestUnconfirmed={actions.ingestUnconfirmed}
      dashboard={data.dashboard}
      storeOptions={data.storeOptions}
      rangeId={rangeId}
      storeFilter={storeFilter}
      categoryFilter={categoryFilter}
      notice={actions.notice}
      loadError={data.loadError}
      productError={data.productError}
      onNavigate={navigate}
      onNavigationClose={() => setNavigationOpen(false)}
      onNavigationToggle={() => setNavigationOpen((isOpen) => !isOpen)}
      onThemeChange={(nextTheme: ThemeMode) => setTheme(nextTheme)}
      onRefresh={refresh}
      onAddSales={actions.addSales}
      onDownloadReport={actions.downloadReport}
      onSignOut={onSignOut}
      onRangeChange={(next) => update({ rangeId: next })}
      onStoreFilterChange={(next) => update({ storeFilter: next })}
      onCategoryFilterChange={(next) => update({ categoryFilter: next })}
    >
      <WorkspaceContent
        model={model}
        subject={subject}
        activeView={activeView}
        dashboard={data.dashboard}
        theme={theme}
        apiReady={data.apiReady}
        activity={data.activity}
        stores={data.stores}
        products={data.products}
        selectedStore={data.selectedStore}
        selectedProduct={data.selectedProduct}
        search={search}
        sort={sort}
        alerts={data.alerts}
        savingAlertId={actions.savingAlertId}
        alertError={actions.alertError}
        loadError={data.loadError}
        detailLoading={data.detailLoading}
        detailError={data.detailError}
        onTheme={setTheme}
        onRetry={refresh}
        onReviewSource={() => navigate('settings')}
        onOpenStore={openStore}
        onOpenProduct={openProduct}
        onViewStores={() => navigate('stores')}
        onViewProducts={() => navigate('products')}
        onBackToStores={() => update({ selectedStoreId: null })}
        onBackToProducts={() => update({ selectedProductId: null })}
        onSearch={(next) => update({ search: next })}
        onSort={(next) => update({ sort: next })}
        onSaveAlert={actions.saveAlert}
      />
    </WorkspaceShell>
  );
}
