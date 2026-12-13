import { useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, Activity, LogOut } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useHealthCheck } from '../hooks/useHealthCheck.js';
import { getNavItemsForRole } from '../utils/navigation.js';

export function Topbar({ user, onOpenMenu, onLogout }) {
  const { theme, toggleTheme } = useTheme();
  const { health, loading: healthLoading, error: healthError, refresh } = useHealthCheck();
  const location = useLocation();

  const navItems = getNavItemsForRole(user?.role);
  const currentNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav?.label || 'AccessLease';

  const dbConnected = health?.database?.status === 'connected';
  const apiUp = health?.status === 'UP' && dbConnected;

  let statusLabel = 'Checking API...';
  let dotClass = 'bg-slate-400';
  if (!healthLoading) {
    if (healthError || !health) {
      statusLabel = 'API Offline';
      dotClass = 'bg-red-500';
    } else if (apiUp) {
      statusLabel = 'API & DB Online';
      dotClass = 'bg-emerald-500';
    } else {
      statusLabel = 'DB Degraded';
      dotClass = 'bg-amber-500';
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-subtle bg-sidebar/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          className="rounded-lg p-2 text-secondary hover:bg-elevated hover:text-primary lg:hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-secondary">
            {user?.role === 'ADMIN' ? 'Administrator Console' : 'Developer Portal'}
          </p>
          <p className="truncate text-sm font-semibold text-primary sm:text-base">{pageTitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={refresh}
          title="Refresh backend connectivity status"
          className="hidden items-center gap-2 rounded-full border border-subtle bg-card px-3 py-1.5 text-xs font-medium text-secondary hover:bg-elevated hover:text-primary sm:inline-flex focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{statusLabel}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-lg border border-subtle bg-card p-2 text-secondary hover:bg-elevated hover:text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-card px-2.5 py-2 text-xs font-medium text-secondary hover:bg-elevated hover:text-primary lg:hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
