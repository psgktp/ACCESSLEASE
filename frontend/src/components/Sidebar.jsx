import { NavLink } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { getNavItemsForRole } from '../utils/navigation.js';

export function Sidebar({ user, open, onClose, onLogout }) {
  const navItems = getNavItemsForRole(user?.role);

  const content = (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex items-center justify-between border-b border-subtle px-4 py-4">
        <BrandLogo />
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-secondary hover:bg-elevated hover:text-primary lg:hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                    : 'text-secondary hover:bg-elevated hover:text-primary'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-subtle p-4">
        <div className="mb-3 rounded-lg bg-elevated/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-primary">{user?.name}</p>
            <StatusBadge status={user?.role} />
          </div>
          <p className="mt-1 truncate text-xs text-secondary">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-subtle bg-card px-3 py-2 text-xs font-semibold text-primary hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-subtle lg:block">{content}</aside>

      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] border-r border-subtle shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
