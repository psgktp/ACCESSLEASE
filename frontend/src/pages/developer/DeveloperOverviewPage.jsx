import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderOpen,
  Clock,
  KeyRound,
  Zap,
  ShieldAlert,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { fetchDashboardStats } from '../../services/dashboardService.js';
import { listLeases } from '../../services/leaseService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { LoadingSpinner } from '../../components/LoadingSpinner.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { formatDateTime, getId } from '../../utils/formatters.js';

export function DeveloperOverviewPage() {
  const [stats, setStats] = useState(null);
  const [activeLeases, setActiveLeases] = useState([]);
  const [recentHistoryLeases, setRecentHistoryLeases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, activeRes, historyRes] = await Promise.all([
        fetchDashboardStats(),
        listLeases({ effectiveState: 'ACTIVE', limit: 5 }),
        listLeases({ history: 'true', limit: 5 }),
      ]);
      setStats(statsRes.data);
      setActiveLeases(activeRes.data || []);
      setRecentHistoryLeases(historyRes.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load developer dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div>
      <PageHeader
        title="Developer Overview"
        description="Track your active temporary leases, remaining operation quota, and recent access activity."
        actions={
          <>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/developer/resources"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Request Access
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading && !stats ? (
        <LoadingSpinner label="Loading personal metrics..." />
      ) : (
        stats && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                label="Available Resources"
                value={stats.availableResources}
                icon={FolderOpen}
                tone="default"
              />
              <StatCard
                label="Pending Requests"
                value={stats.myPendingRequests}
                icon={Clock}
                tone="warning"
              />
              <StatCard
                label="Active Leases"
                value={stats.myActiveLeases}
                icon={KeyRound}
                tone="success"
              />
              <StatCard
                label="Remaining Quota"
                value={stats.myRemainingOperations}
                hint={`${stats.myTotalOperations} total used`}
                icon={Zap}
                tone="default"
              />
              <StatCard
                label="Denied Attempts"
                value={stats.myDeniedAttempts}
                icon={ShieldAlert}
                tone="danger"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-primary">Active Leases</h2>
                  <Link to="/developer/leases" className="text-xs font-semibold text-blue-500 hover:underline">
                    View All
                  </Link>
                </div>
                {activeLeases.length === 0 ? (
                  <p className="text-xs text-secondary">
                    You have no active leases. Request access from the Resource Catalog.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeLeases.map((lease) => (
                      <div
                        key={getId(lease)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-subtle bg-elevated/50 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-primary">
                            {lease.resource?.name || lease.resourceId}
                          </p>
                          <p className="text-xs text-secondary">
                            {lease.remainingUsage} of {lease.maxUsage} ops left · Expires{' '}
                            {formatDateTime(lease.expiresAt)}
                          </p>
                        </div>
                        <Link
                          to={`/developer/workspace?leaseId=${getId(lease)}`}
                          className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                        >
                          Open
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-primary">Recently Ended Leases</h2>
                  <Link to="/developer/leases" className="text-xs font-semibold text-blue-500 hover:underline">
                    Lease History
                  </Link>
                </div>
                {recentHistoryLeases.length === 0 ? (
                  <p className="text-xs text-secondary">No expired, exhausted, or revoked leases yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {recentHistoryLeases.map((lease) => (
                      <div
                        key={getId(lease)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-subtle bg-elevated/40 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-primary">
                            {lease.resource?.name || lease.resourceId}
                          </p>
                          <p className="text-xs text-secondary">
                            Used {lease.usedCount}/{lease.maxUsage} · Ended{' '}
                            {formatDateTime(lease.revokedAt || lease.expiresAt)}
                          </p>
                        </div>
                        <StatusBadge status={lease.effectiveState} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-primary">Recent Personal Access History</h2>
                <Link to="/developer/history" className="text-xs font-semibold text-blue-500 hover:underline">
                  Full History
                </Link>
              </div>
              {(!stats.personalAccessHistory || stats.personalAccessHistory.length === 0) ? (
                <p className="text-xs text-secondary">No personal audit events recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-subtle text-left text-xs">
                    <thead>
                      <tr className="text-secondary">
                        <th className="py-2 pr-4 font-semibold uppercase">Time</th>
                        <th className="py-2 pr-4 font-semibold uppercase">Action</th>
                        <th className="py-2 pr-4 font-semibold uppercase">Outcome</th>
                        <th className="py-2 font-semibold uppercase">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle">
                      {stats.personalAccessHistory.map((ev) => (
                        <tr key={getId(ev)}>
                          <td className="py-2.5 pr-4 whitespace-nowrap text-secondary">
                            {formatDateTime(ev.createdAt)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono font-medium text-primary">{ev.action}</td>
                          <td className="py-2.5 pr-4">
                            <StatusBadge status={ev.outcome} />
                          </td>
                          <td className="py-2.5 text-secondary">{ev.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )
      )}
    </div>
  );
}
