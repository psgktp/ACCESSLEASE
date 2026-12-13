import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, XCircle, ExternalLink, AlertTriangle } from 'lucide-react';
import { cancelAccessRequest, listAccessRequests } from '../../services/requestService.js';
import { listResources } from '../../services/resourceService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ConfirmationDialog } from '../../components/ConfirmationDialog.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function DeveloperRequestsPage() {
  const { addToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [resourcesMap, setResourcesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadResources = useCallback(async () => {
    try {
      const res = await listResources();
      const map = {};
      for (const r of res.data || []) map[getId(r)] = r;
      setResourcesMap(map);
    } catch {
      // Non-fatal fallback
    }
  }, []);

  const loadRequests = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listAccessRequests({
          page,
          limit: 20,
          status: statusFilter || undefined,
        });
        setRequests(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: (res.data || []).length });
      } catch (err) {
        setError(err.message || 'Failed to load your requests.');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter],
  );

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  useEffect(() => {
    loadRequests(1);
  }, [loadRequests]);

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cancelAccessRequest(getId(cancelTarget));
      addToast({ type: 'info', title: 'Request cancelled', message: 'Your pending request was cancelled.' });
      setCancelTarget(null);
      await loadRequests(meta.page);
    } catch (err) {
      addToast({ type: 'error', title: 'Cancellation failed', message: err.message });
      setCancelTarget(null);
      await loadRequests(meta.page);
    } finally {
      setCancelling(false);
    }
  };

  const columns = [
    {
      key: 'resource',
      label: 'Resource',
      render: (row) => {
        const res = resourcesMap[row.resourceId];
        return (
          <div>
            <p className="font-medium text-primary">{res?.name || shortId(row.resourceId)}</p>
            <p className="font-mono text-[11px] text-secondary">{res?.key || row.resourceId}</p>
          </div>
        );
      },
    },
    {
      key: 'requested',
      label: 'Requested',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1">
            {(row.requestedPermissions || []).map((p) => (
              <PermissionLabel key={p} permission={p} />
            ))}
          </div>
          <p className="text-xs text-secondary">
            {row.requestedDurationMinutes}m · {row.requestedMaxUsage} ops
          </p>
        </div>
      ),
    },
    {
      key: 'approved',
      label: 'Approved Terms',
      render: (row) =>
        row.approvedTerms ? (
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap gap-1">
              {(row.approvedTerms.permissions || []).map((p) => (
                <PermissionLabel key={p} permission={p} />
              ))}
            </div>
            <p className="text-secondary">
              {row.approvedTerms.durationMinutes}m · {row.approvedTerms.maxUsage} ops
            </p>
          </div>
        ) : (
          <span className="text-xs text-secondary">—</span>
        ),
    },
    {
      key: 'reason',
      label: 'Reason / Note',
      render: (row) => (
        <div className="max-w-xs space-y-1 text-xs">
          <p className="break-words text-secondary">{row.reason}</p>
          {row.reviewNote && (
            <p className="break-words text-primary">
              <span className="font-semibold">Review:</span> {row.reviewNote}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge status={row.status} />
          <p className="text-[11px] text-secondary">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        if (row.status === 'PENDING') {
          return (
            <button
              type="button"
              onClick={() => setCancelTarget(row)}
              className="inline-flex items-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-500 hover:bg-red-500/20"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
          );
        }
        if (row.status === 'APPROVED') {
          if (row.leaseId) {
            return (
              <Link
                to={`/developer/workspace?leaseId=${row.leaseId}`}
                className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Open Lease
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 text-xs text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Pending lease recovery
            </span>
          );
        }
        return <span className="text-xs text-secondary">—</span>;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="My Access Requests"
        description="Track approval decisions, approved terms, and linked leases for your access requests."
        actions={
          <>
            <button
              type="button"
              onClick={() => loadRequests(meta.page)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/developer/resources"
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              New Request
            </Link>
          </>
        }
      />

      <div className="mb-4">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadRequests(meta.page)} />}

      <DataTable
        columns={columns}
        rows={requests}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No access requests yet"
        emptyDescription="Browse the Resource Catalog to request temporary access."
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadRequests(p)}
      />

      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        title="Cancel Access Request"
        confirmLabel="Cancel Request"
        confirmTone="danger"
        loading={cancelling}
        message="Are you sure you want to cancel this pending access request?"
      />
    </div>
  );
}
