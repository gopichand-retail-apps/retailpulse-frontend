import { Suspense, type ReactNode, type RefObject } from 'react';
import { Download, Menu, Moon, RefreshCw, Sun, Upload, WifiOff, X } from 'lucide-react';
import { isMock } from '../config';
import { useNavigationDrawer } from '../hooks/use-navigation-drawer';
import { copy, timestamp } from '../lib/presentation';
import type {
  AlertRule,
  DashboardData,
  PublicModel,
  StoreOption,
  Subject,
  ThemeMode,
  WorkspaceView,
} from '../lib/types';
import { NavigationDrawer } from './NavigationDrawer';
import { ReportFilters } from './ReportFilters';
import { SourceBanner } from './SourceStatus';
import { LoadingState } from './WorkspaceContent';

interface WorkspaceShellProps {
  model: PublicModel;
  subject: Subject;
  activeView: WorkspaceView;
  navigationOpen: boolean;
  offline: boolean;
  apiReady: boolean;
  alerts: AlertRule[];
  theme: ThemeMode;
  lastUpdated: string | null;
  dataLoading: boolean;
  productsLoading: boolean;
  busyAction: 'ingest' | 'export' | null;
  ingestUnconfirmed: boolean;
  dashboard: DashboardData | null;
  storeOptions: StoreOption[];
  rangeId: string;
  storeFilter: string;
  categoryFilter: string;
  notice: { message: string; tone: 'success' | 'error' | 'pending' } | null;
  loadError: string | null;
  productError: string | null;
  children: ReactNode;
  onNavigate: (view: WorkspaceView) => void;
  onNavigationClose: () => void;
  onNavigationToggle: () => void;
  onThemeChange: (theme: ThemeMode) => void;
  onRefresh: () => void;
  onAddSales: () => void;
  onDownloadReport: () => void;
  onSignOut: () => void;
  onRangeChange: (rangeId: string) => void;
  onStoreFilterChange: (storeId: string) => void;
  onCategoryFilterChange: (category: string) => void;
}

export function WorkspaceShell(props: WorkspaceShellProps) {
  const { model, activeView, navigationOpen, theme, children } = props;
  const drawer = useNavigationDrawer(navigationOpen, props.onNavigationClose);
  const pageTitle = copy(model, `${activeView}Title`);
  const pageDescription = copy(model, `${activeView}Description`);

  return (
    <div className="app-shell" data-theme={theme} data-mode={isMock ? 'mock' : 'live'}>
      {navigationOpen ? (
        <button
          className="navigation-scrim"
          type="button"
          // Pointer-only: the workspace behind it is inert, so Escape is the keyboard way out.
          tabIndex={-1}
          aria-label={copy(model, 'closeNavigation')}
          onClick={props.onNavigationClose}
        />
      ) : null}
      <NavigationDrawer
        model={model}
        subject={props.subject}
        activeView={activeView}
        open={navigationOpen}
        inert={drawer.drawerInert}
        drawerRef={drawer.drawerRef}
        apiReady={props.apiReady}
        alerts={props.alerts}
        onNavigate={props.onNavigate}
        onSignOut={props.onSignOut}
      />
      <div className="workspace-main" inert={drawer.backgroundInert}>
        <WorkspaceTopbar
          model={model}
          pageTitle={pageTitle}
          theme={theme}
          navigationOpen={navigationOpen}
          toggleRef={drawer.toggleRef}
          lastUpdated={props.lastUpdated}
          onNavigationToggle={props.onNavigationToggle}
          onThemeChange={props.onThemeChange}
        />
        <main className="workspace-content" aria-busy={props.dataLoading || props.productsLoading}>
          <WorkspacePageHeading
            model={model}
            pageTitle={pageTitle}
            pageDescription={pageDescription}
            dataLoading={props.dataLoading}
            busyAction={props.busyAction}
            ingestUnconfirmed={props.ingestUnconfirmed}
            subject={props.subject}
            sampleSalesAvailable={props.dashboard?.source.profile !== 'empty'}
            hasDashboard={props.dashboard !== null}
            onRefresh={props.onRefresh}
            onAddSales={props.onAddSales}
            onDownloadReport={props.onDownloadReport}
          />
          {activeView !== 'settings' ? (
            <ReportFilters
              model={model}
              rangeId={props.rangeId}
              storeFilter={props.storeFilter}
              storeOptions={props.storeOptions}
              categoryFilter={props.categoryFilter}
              onRangeChange={props.onRangeChange}
              onStoreFilterChange={props.onStoreFilterChange}
              onCategoryFilterChange={props.onCategoryFilterChange}
            />
          ) : null}
          <WorkspaceFeedback
            model={model}
            offline={props.offline}
            dataLoading={props.dataLoading}
            notice={props.notice}
            loadError={props.loadError}
            productError={props.productError}
            dashboard={props.dashboard}
            activeView={activeView}
            onRefresh={props.onRefresh}
          />
          {activeView !== 'settings' && props.dashboard ? (
            <SourceBanner model={model} source={props.dashboard.source} />
          ) : null}
          <section className="view-content" aria-label={pageTitle}>
            <Suspense fallback={<LoadingState model={model} />}>{children}</Suspense>
          </section>
        </main>
      </div>
    </div>
  );
}

function WorkspaceTopbar({
  model,
  pageTitle,
  theme,
  navigationOpen,
  toggleRef,
  lastUpdated,
  onNavigationToggle,
  onThemeChange,
}: Pick<
  WorkspaceShellProps,
  'model' | 'theme' | 'navigationOpen' | 'lastUpdated' | 'onNavigationToggle' | 'onThemeChange'
> & { pageTitle: string; toggleRef: RefObject<HTMLButtonElement | null> }) {
  const ThemeIcon = theme === 'light' ? Moon : Sun;
  return (
    <header className="workspace-topbar">
      <button
        ref={toggleRef}
        type="button"
        className="icon-button mobile-navigation-toggle"
        aria-label={copy(model, navigationOpen ? 'closeNavigation' : 'openNavigation')}
        onClick={onNavigationToggle}
      >
        {navigationOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
      </button>
      <div className="topbar-context">
        <span>{copy(model, 'workspace')}</span>
        <span className="context-divider">/</span>
        <strong>{pageTitle}</strong>
      </div>
      <div className="topbar-actions">
        {lastUpdated ? (
          <span className="last-updated">
            {copy(model, 'lastUpdated')} · {timestamp(model, lastUpdated)}
          </span>
        ) : null}
        <button
          type="button"
          className="icon-button theme-toggle"
          aria-label={copy(model, 'themeToggle')}
          onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
        >
          <ThemeIcon size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

function WorkspacePageHeading({
  model,
  pageTitle,
  pageDescription,
  dataLoading,
  busyAction,
  ingestUnconfirmed,
  subject,
  sampleSalesAvailable,
  hasDashboard,
  onRefresh,
  onAddSales,
  onDownloadReport,
}: {
  model: PublicModel;
  pageTitle: string;
  pageDescription: string;
  dataLoading: boolean;
  busyAction: WorkspaceShellProps['busyAction'];
  ingestUnconfirmed: boolean;
  subject: Subject;
  sampleSalesAvailable: boolean;
  hasDashboard: boolean;
  onRefresh: () => void;
  onAddSales: () => void;
  onDownloadReport: () => void;
}) {
  return (
    <div className="page-heading-row">
      <div className="page-heading-copy">
        <span className="page-eyebrow">
          {copy(model, 'greeting')}, {subject.name}
        </span>
        <h1>{pageTitle}</h1>
        <p>{pageDescription}</p>
      </div>
      <div className="page-actions">
        <button
          type="button"
          className="icon-button refresh-button"
          aria-label={copy(model, 'refresh')}
          title={copy(model, 'refresh')}
          onClick={onRefresh}
          disabled={dataLoading}
        >
          <RefreshCw size={16} className={dataLoading ? 'is-spinning' : undefined} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={onAddSales}
          disabled={busyAction !== null || !sampleSalesAvailable || !subject.capabilities.ingest}
          title={ingestHint(model, subject, sampleSalesAvailable)}
        >
          <Upload size={15} aria-hidden="true" />
          {copy(model, ingestUnconfirmed ? 'ingestRetry' : 'ingest')}
        </button>
        <button
          type="button"
          className="button button-primary"
          onClick={onDownloadReport}
          disabled={busyAction !== null || !hasDashboard}
        >
          <Download size={15} aria-hidden="true" />
          {copy(model, 'export')}
        </button>
      </div>
    </div>
  );
}

function ingestHint(model: PublicModel, subject: Subject, sampleSalesAvailable: boolean): string | undefined {
  if (!subject.capabilities.ingest) return copy(model, 'ingestOwnerOnly');
  return sampleSalesAvailable ? undefined : copy(model, 'ingestUnavailable');
}

function WorkspaceFeedback({
  model,
  offline,
  dataLoading,
  notice,
  loadError,
  productError,
  dashboard,
  activeView,
  onRefresh,
}: Pick<
  WorkspaceShellProps,
  | 'model'
  | 'offline'
  | 'dataLoading'
  | 'notice'
  | 'loadError'
  | 'productError'
  | 'dashboard'
  | 'activeView'
  | 'onRefresh'
>) {
  return (
    <>
      {offline ? (
        <div className="offline-notice" role="status">
          <WifiOff size={17} aria-hidden="true" />
          <span>{copy(model, 'offlineNotice')}</span>
          <button type="button" className="button button-secondary" onClick={onRefresh} disabled={dataLoading}>
            <RefreshCw size={15} aria-hidden="true" />
            {copy(model, 'offlineRetry')}
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className={`notice notice-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.message}
        </div>
      ) : null}
      {loadError && dashboard ? (
        <p className="inline-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {productError && activeView === 'products' ? (
        <p className="inline-error" role="alert">
          {productError}
        </p>
      ) : null}
    </>
  );
}
