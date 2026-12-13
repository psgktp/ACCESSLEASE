import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, TerminalSquare } from 'lucide-react';
import { listLeases } from '../../services/leaseService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { UsageProgress } from '../../components/UsageProgress.jsx';
import { LeaseCountdown } from '../../components/LeaseCountdown.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function DeveloperLeasesPage() {
  const [leases, setLeases] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [stateFilter, setStateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLeases = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listLeases({
          page,
          limit: 20,
          effectiveState: stateFilter || undefined,
        });
        setLeases(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: (res.data || []).length });
      } catch (err) {
        setError(err.message || 'Failed to load your leases.');
      } finally {
        setLoading(false);
      }
    },
    [stateFilter],
  );

  useEffect(() => {
    loadLeases(1);
  }, [loadLeases]);

  const handleCountdownExpire = useCallback(() => {
    loadLeases(meta.page);
  }, [loadLeases, meta.page]);

  const columns = [
    {
      key: 'resource',
      label: 'Resource',
      render: (row) => (
        <div>
          <p className="font-medium text-primary">{row.resource?.name || shortId(row.resourceId)}</p>
          <p className="font-mono text-[11px] text-secondary">{shortId(getId(row))}</p>
        </div>
      ),
    },
    {
      key: 'permissions',
      label: 'Granted Permissions',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.permissions || []).map((p) => (
            <PermissionLabel key={p} permission={p} />
          ))}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Effective Status',
      render: (row) => <StatusBadge status={row.effectiveState} />,
    },
    {
      key: 'countdown',
      label: 'Time Remaining',
      render: (row) => (
        <div className="space-y-1">
          <LeaseCountdown
            expiresAt={row.expiresAt}
            isTerminal={row.effectiveState === 'REVOKED' || row.effectiveState === 'EXHAUSTED'}
            onExpire={row.effectiveState === 'ACTIVE' ? handleCountdownExpire : undefined}
          />
          <p className="text-[11px] text-secondary">Expires {formatDateTime(row.expiresAt)}</p>
        </div>
      ),
    },
    {
      key: 'usage',
      label: 'Operations Quota',
      render: (row) => <UsageProgress used={row.usedCount} max={row.maxUsage} />,
    },
    {
      key: 'actions',
      label: 'Workspace',
      render: (row) => (
        <Link
          to={`/developer/workspace?leaseId=${getId(row)}`}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            row.effectiveState === 'ACTIVE'
              ? 'bg-blue-600 text-white hover:bg-blue-500'
              : 'border border-subtle bg-elevated text-primary hover:opacity-80'
          }`}
        >
          <TerminalSquare className="h-3.5 w-3.5" />
          Open Workspace
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="My Access Leases"
        description="View your granted temporary leases, live remaining time, and operation allowances."
        actions={
          <button
            type="button"
            onClick={() => loadLeases(meta.page)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <div className="mb-4">
        <select
          aria-label="Filter by lease status"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Leases</option>
          <option value="ACTIVE">Active</option>
          <option value="EXPIRED">Expired</option>
          <option value="EXHAUSTED">Exhausted</option>
          <option value="REVOKED">Revoked</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="UNAVAILABLE">Unavailable</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadLeases(meta.page)} />}

      <DataTable
        columns={columns}
        rows={leases}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No leases found"
        emptyDescription="Once an administrator approves your request, your temporary lease will appear here."
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadLeases(p)}
      />
    </div>
  );
}
