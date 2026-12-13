import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { listAuditLogs } from '../../services/auditService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { LoadingSpinner } from '../../components/LoadingSpinner.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listAuditLogs({
          page,
          limit: 20,
          outcome: outcomeFilter || undefined,
          action: actionFilter.trim() || undefined,
        });
        setLogs(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: (res.data || []).length });
      } catch (err) {
        setError(err.message || 'Failed to load audit logs.');
      } finally {
        setLoading(false);
      }
    },
    [outcomeFilter, actionFilter],
  );

  useEffect(() => {
    loadLogs(1);
  }, [loadLogs]);

  return (
    <div>
      <PageHeader
        title="Security Audit Logs"
        description="Append-only event feed of authentication, access decisions, lease revocations, and protected resource operations."
        actions={
          <button
            type="button"
            onClick={() => loadLogs(meta.page)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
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

        <input
          type="text"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value.toUpperCase())}
          placeholder="Exact action (e.g. RESOURCE_ACCESS_DENIED)"
          className="flex-1 rounded-lg border border-subtle bg-card px-3 py-2 font-mono text-xs text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {error && <ErrorState message={error} onRetry={() => loadLogs(meta.page)} />}

      {loading ? (
        <div className="rounded-xl border border-subtle bg-card">
          <LoadingSpinner label="Loading audit log events..." />
        </div>
      ) : logs.length === 0 ? (
        <EmptyState title="No audit events match your filters" />
      ) : (
        <div className="overflow-hidden rounded-xl border border-subtle bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-subtle text-left text-xs">
              <thead className="bg-elevated/70">
                <tr className="uppercase tracking-wider text-secondary">
                  <th className="w-8 px-3 py-3" />
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Outcome</th>
                  <th className="px-4 py-3 font-semibold">Lease / Resource</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {logs.map((ev) => {
                  const id = getId(ev);
                  const expanded = expandedId === id;
                  return (
                    <Fragment key={id}>
                      <tr className="hover:bg-elevated/40">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : id)}
                            className="rounded p-1 text-secondary hover:bg-elevated hover:text-primary"
                            aria-label="Toggle event details"
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-secondary">
                          {formatDateTime(ev.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-primary">{ev.action}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={ev.actorRole} />
                            <span className="font-mono text-[11px] text-secondary">
                              {shortId(ev.actorId)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={ev.outcome} />
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-secondary">
                          {ev.leaseId ? `L:${shortId(ev.leaseId)}` : '—'}
                          {ev.resourceId ? ` · R:${shortId(ev.resourceId)}` : ''}
                        </td>
                        <td className="px-4 py-3 text-secondary">{ev.reason || '—'}</td>
                      </tr>
                      {expanded && (
                        <tr className="bg-elevated/40">
                          <td colSpan={7} className="px-6 py-3">
                            <pre className="overflow-x-auto rounded-lg bg-app p-3 font-mono text-[11px] text-primary">
                              {JSON.stringify(
                                {
                                  id,
                                  targetType: ev.targetType,
                                  targetId: ev.targetId,
                                  leaseId: ev.leaseId,
                                  resourceId: ev.resourceId,
                                  ipAddress: ev.ipAddress,
                                  metadata: ev.metadata,
                                },
                                null,
                                2,
                              )}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadLogs(p)}
      />
    </div>
  );
}
