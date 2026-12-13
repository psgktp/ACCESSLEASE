import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { listAuditLogs } from '../../services/auditService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function DeveloperHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listAuditLogs({
          page,
          limit: 20,
          outcome: outcomeFilter || undefined,
        });
        setLogs(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: (res.data || []).length });
      } catch (err) {
        setError(err.message || 'Failed to load access history.');
      } finally {
        setLoading(false);
      }
    },
    [outcomeFilter],
  );

  useEffect(() => {
    loadHistory(1);
  }, [loadHistory]);

  const columns = [
    {
      key: 'createdAt',
      label: 'Timestamp',
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-secondary">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => <span className="font-mono text-xs font-medium text-primary">{row.action}</span>,
    },
    {
      key: 'outcome',
      label: 'Outcome',
      render: (row) => <StatusBadge status={row.outcome} />,
    },
    {
      key: 'leaseId',
      label: 'Lease',
      render: (row) => (
        <span className="font-mono text-xs text-secondary">{row.leaseId ? shortId(row.leaseId) : '—'}</span>
      ),
    },
    {
      key: 'reason',
      label: 'Details / Reason',
      render: (row) => <span className="text-xs text-secondary">{row.reason || '—'}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Personal Access History"
        description="View audit events scoped strictly to your own authenticated account."
        actions={
          <button
            type="button"
            onClick={() => loadHistory(meta.page)}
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
          aria-label="Filter by outcome"
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Outcomes</option>
          <option value="SUCCESS">Success</option>
          <option value="DENIED">Denied</option>
          <option value="FAILURE">Failure</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadHistory(meta.page)} />}

      <DataTable
        columns={columns}
        rows={logs}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No access history found"
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadHistory(p)}
      />
    </div>
  );
}
