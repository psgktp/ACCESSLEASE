import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Database,
  Clock,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { fetchDashboardStats } from '../../services/dashboardService.js';
import { listResources } from '../../services/resourceService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { LoadingSpinner } from '../../components/LoadingSpinner.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function AdminOverviewPage() {
  const [stats, setStats] = useState(null);
  const [resourceNames, setResourceNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, resRes] = await Promise.all([fetchDashboardStats(), listResources()]);
      setStats(statsRes.data);
      const map = {};
      for (const r of resRes.data || []) {
        map[getId(r)] = r.name;
      }
      setResourceNames(map);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const leaseDistribution = stats
    ? [
        { state: 'Active', count: stats.activeLeases || 0, color: '#22C55E' },
        { state: 'Expired', count: stats.expiredLeases || 0, color: '#64748B' },
        { state: 'Exhausted', count: stats.exhaustedLeases || 0, color: '#F59E0B' },
        { state: 'Revoked', count: stats.revokedLeases || 0, color: '#EF4444' },
        { state: 'Scheduled', count: stats.scheduledLeases || 0, color: '#3B82F6' },
        { state: 'Unavailable', count: stats.unavailableLeases || 0, color: '#94A3B8' },
      ]
    : [];

  const usageChartData = (stats?.usageByResource || []).map((item) => ({
    name: resourceNames[item.resourceId] || shortId(item.resourceId),
    operations: item.admittedOperations || 0,
  }));

  return (
    <div>
      <PageHeader
        title="Security Operations Overview"
        description="Real-time governance metrics across users, access requests, temporary leases, and audit events."
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Stats
          </button>
        }
      />

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading && !stats ? (
        <LoadingSpinner label="Loading dashboard metrics..." />
      ) : (
        stats && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                label="Pending Requests"
                value={stats.pendingRequests}
                hint="Awaiting administrator review"
                icon={Clock}
                tone="warning"
              />
              <StatCard
                label="Active Leases"
                value={stats.activeLeases}
                hint={`${stats.expiredLeases} expired · ${stats.exhaustedLeases} exhausted · ${stats.revokedLeases} revoked`}
                icon={KeyRound}
                tone="success"
              />
              <StatCard
                label="Admitted Operations"
                value={stats.admittedOperations}
                hint="Total quota-consuming operations"
                icon={ShieldCheck}
                tone="default"
              />
              <StatCard
                label="Denied Attempts"
                value={stats.deniedAttempts}
                hint={`${stats.deniedAttempts24h ?? 0} in the last 24 hours`}
                icon={ShieldAlert}
                tone="danger"
              />
              <StatCard
                label="Active Resources"
                value={stats.activeResources}
                hint="Enabled in resource catalog"
                icon={Database}
                tone="default"
              />
              <StatCard
                label="Total Users"
                value={stats.totalUsers}
                hint="Registered platform accounts"
                icon={Users}
                tone="default"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-primary">Lease State Distribution</h2>
                    <p className="text-xs text-secondary">Server-evaluated effective lease states</p>
                  </div>
                  <Link to="/admin/leases" className="text-xs font-semibold text-blue-500 hover:underline">
                    View Leases
                  </Link>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={leaseDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#172334',
                          borderColor: '#29384C',
                          color: '#F1F5F9',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {leaseDistribution.map((entry) => (
                          <Cell key={entry.state} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-primary">Admitted Usage by Resource</h2>
                    <p className="text-xs text-secondary">Cumulative operations per protected resource</p>
                  </div>
                  <Link to="/admin/resources" className="text-xs font-semibold text-blue-500 hover:underline">
                    Manage Resources
                  </Link>
                </div>
                {usageChartData.length === 0 ? (
                  <div className="flex h-64 items-center justify-center text-xs text-secondary">
                    No admitted operations recorded yet.
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={usageChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#172334',
                            borderColor: '#29384C',
                            color: '#F1F5F9',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="operations" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </div>

            <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-primary">Recent Security Activity</h2>
                  <p className="text-xs text-secondary">Latest 10 recorded audit events</p>
                </div>
                <Link to="/admin/audit-logs" className="text-xs font-semibold text-blue-500 hover:underline">
                  Full Audit Log
                </Link>
              </div>
              {(!stats.recentActivity || stats.recentActivity.length === 0) ? (
                <p className="text-xs text-secondary">No recent audit events recorded.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-subtle text-left text-xs">
                    <thead>
                      <tr className="text-secondary">
                        <th className="py-2 pr-4 font-semibold uppercase">Time</th>
                        <th className="py-2 pr-4 font-semibold uppercase">Action</th>
                        <th className="py-2 pr-4 font-semibold uppercase">Actor Role</th>
                        <th className="py-2 pr-4 font-semibold uppercase">Outcome</th>
                        <th className="py-2 font-semibold uppercase">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle">
                      {stats.recentActivity.map((ev) => (
                        <tr key={getId(ev)}>
                          <td className="py-2.5 pr-4 whitespace-nowrap text-secondary">
                            {formatDateTime(ev.createdAt)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono font-medium text-primary">{ev.action}</td>
                          <td className="py-2.5 pr-4">
                            <StatusBadge status={ev.actorRole} />
                          </td>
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
