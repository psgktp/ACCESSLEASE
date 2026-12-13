import { useState } from 'react';
import { RefreshCw, Shield, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatDateTime } from '../utils/formatters.js';

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await refreshProfile();
      addToast({ type: 'success', title: 'Profile synced', message: 'Fetched latest account state from backend.' });
    } catch (err) {
      addToast({ type: 'error', title: 'Sync failed', message: err.message });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Profile & Appearance"
        description="Inspect your authenticated account details and customize your workspace theme."
        actions={
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync Profile
          </button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-blue-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-primary">Account Identity</h2>
          </div>

          <dl className="divide-y divide-subtle text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-secondary">Full Name</dt>
              <dd className="font-medium text-primary">{user?.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-secondary">Email</dt>
              <dd className="break-all font-mono text-xs text-primary">{user?.email}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-secondary">Server Role</dt>
              <dd>
                <StatusBadge status={user?.role} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-secondary">Account Status</dt>
              <dd>
                <StatusBadge status={user?.isActive ? 'ACTIVE' : 'INACTIVE'} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-secondary">Created</dt>
              <dd className="text-xs text-secondary">{formatDateTime(user?.createdAt)}</dd>
            </div>
          </dl>

          <p className="mt-4 rounded-lg bg-elevated/70 p-3 text-xs text-secondary">
            Your JWT access token is stored strictly in React memory for security. Refreshing the browser tab clears the session and requires signing in again.
          </p>
        </section>

        <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
          <h2 className="mb-1 text-base font-semibold text-primary">Appearance Preferences</h2>
          <p className="mb-4 text-xs text-secondary">
            Theme preference is stored locally in your browser. No authentication data is persisted.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors ${
                theme === 'dark'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-subtle bg-elevated/50 hover:bg-elevated'
              }`}
            >
              <Moon className="h-5 w-5 text-blue-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-primary">Dark Slate</p>
                <p className="text-xs text-secondary">Default security console</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors ${
                theme === 'light'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-subtle bg-elevated/50 hover:bg-elevated'
              }`}
            >
              <Sun className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-primary">Light Slate</p>
                <p className="text-xs text-secondary">High-contrast daylight view</p>
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
