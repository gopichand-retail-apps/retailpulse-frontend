import type { RefObject } from 'react';
import { BellRing, ChartNoAxesCombined, LayoutDashboard, LogOut, PackageSearch, Settings2, Store } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { APP_VERSION } from '../app-version';
import { copy } from '../lib/presentation';
import type { AlertRule, PublicModel, Subject, WorkspaceView } from '../lib/types';

const navigationIcons: Record<string, LucideIcon> = {
  LayoutDashboard,
  ChartNoAxesCombined,
  Store,
  PackageSearch,
  BellRing,
  Settings2,
};

interface NavigationDrawerProps {
  model: PublicModel;
  subject: Subject;
  activeView: WorkspaceView;
  open: boolean;
  /** True while the drawer is closed in the drawer layout: it must not be reachable by keyboard or screen reader. */
  inert: boolean;
  drawerRef: RefObject<HTMLElement | null>;
  apiReady: boolean;
  alerts: AlertRule[];
  onNavigate: (view: WorkspaceView) => void;
  onSignOut: () => void;
}

export function NavigationDrawer({
  model,
  subject,
  activeView,
  open,
  inert,
  drawerRef,
  apiReady,
  alerts,
  onNavigate,
  onSignOut,
}: NavigationDrawerProps) {
  return (
    <aside ref={drawerRef} className={open ? 'sidebar is-open' : 'sidebar'} inert={inert}>
      <div className="brand-lockup">
        <span className="brand-mark">
          <ChartNoAxesCombined size={21} aria-hidden="true" />
        </span>
        <span className="brand-wordmark">{model.app.name}</span>
      </div>
      <div className="sidebar-workspace">
        <span className="workspace-overline">{copy(model, 'workspace')}</span>
        <span className="workspace-name">{copy(model, 'networkName')}</span>
      </div>
      <nav className="primary-navigation" aria-label={copy(model, 'primaryNavigation')}>
        <span className="navigation-section-label">{copy(model, 'navigationSection')}</span>
        {model.navigation.map((item) => (
          <NavigationItem
            key={item.id}
            item={item}
            model={model}
            active={activeView === item.id}
            hasTriggeredAlerts={alerts.some((alert) => alert.enabled && alert.triggered)}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <span className={apiReady ? 'status-dot' : 'status-dot is-down'} aria-hidden="true" />
          <span>{copy(model, apiReady ? 'apiReady' : 'apiUnavailable')}</span>
        </div>
        <div className="profile-row">
          <span className="profile-avatar" aria-hidden="true">
            {initials(subject.name)}
          </span>
          <span className="profile-copy">
            <small>
              {copy(model, 'releaseVersion')} {APP_VERSION}
            </small>
            <strong>{subject.name}</strong>
            <small>{copy(model, subject.role === 'owner' ? 'roleOwner' : 'roleManager')}</small>
          </span>
          <button
            type="button"
            className="icon-button sign-out-button"
            aria-label={copy(model, 'signOut')}
            title={copy(model, 'signOut')}
            onClick={onSignOut}
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function initials(name: string): string {
  const letters = name
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase());
  return (letters.length > 1 ? letters[0]! + letters[letters.length - 1]! : (letters[0] ?? '')).slice(0, 2);
}

function NavigationItem({
  item,
  model,
  active,
  hasTriggeredAlerts,
  onNavigate,
}: {
  item: PublicModel['navigation'][number];
  model: PublicModel;
  active: boolean;
  hasTriggeredAlerts: boolean;
  onNavigate: (view: WorkspaceView) => void;
}) {
  const Icon = navigationIcons[item.icon] ?? LayoutDashboard;
  return (
    <button
      type="button"
      className={active ? 'navigation-link is-active' : 'navigation-link'}
      aria-current={active ? 'page' : undefined}
      onClick={() => onNavigate(item.id)}
    >
      <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
      <span>{item.label}</span>
      {item.id === 'alerts' && hasTriggeredAlerts ? (
        <span className="navigation-indicator" aria-label={copy(model, 'triggeredStatus')} />
      ) : null}
    </button>
  );
}
