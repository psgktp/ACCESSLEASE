import { useCallback, useEffect, useState } from 'react';
import { Ban, Eye, RefreshCw } from 'lucide-react';
import { listLeases, revokeLease } from '../../services/leaseService.js';
import { listUsers } from '../../services/userService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { UsageProgress } from '../../components/UsageProgress.jsx';
import { LeaseCountdown } from '../../components/LeaseCountdown.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Modal } from '../../components/Modal.jsx';
import { ConfirmationDialog } from '../../components/ConfirmationDialog.jsx';
import { FormField } from '../../components/FormField.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function AdminLeasesPage() {
  const { addToast } = useToast();
  const [leases, setLeases] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [stateFilter, setStateFilter] = useState('');
  const [usersMap, setUsersMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detailLease, setDetailLease] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState('');
  const [revoking, setRevoking] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const res = await listUsers({ page: 1, limit: 100 });
      const map = {};
      for (const u of res.data || []) map[getId(u)] = u;
      setUsersMap(map);
    } catch {
      // Non-fatal fallback
    }
  }, []);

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
        setError(err.message || 'Failed to load leases.');
      } finally {
        setLoading(false);
      }
    },
    [stateFilter],
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    loadLeases(1);
  }, [loadLeases]);

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeError('');
    if (!revokeReason.trim()) {
      setRevokeError('Please enter a revocation reason.');
      return;
    }

    setRevoking(true);
    try {
      await revokeLease(getId(revokeTarget), revokeReason.trim());
      addToast({
        type: 'warning',
        title: 'Lease revoked',
        message: 'Subsequent protected operations using this lease will be denied.',
      });
      setRevokeTarget(null);
      setRevokeReason('');
      await loadLeases(meta.page);
    } catch (err) {
      setRevokeError(err.message || 'Failed to revoke lease.');
    } finally {
      setRevoking(false);
    }
  };

  const columns = [
    {
      key: 'resource',
      label: 'Resource / Lease',
      render: (row) => (
        <div>
          <p className="font-medium text-primary">{row.resource?.name || shortId(row.resourceId)}</p>
          <p className="font-mono text-[11px] text-secondary">{shortId(getId(row))}</p>
        </div>
      ),
    },
    {
      key: 'user',
      label: 'Developer',
      render: (row) => {
        const u = usersMap[row.userId];
        return (
          <div>
            <p className="font-medium text-primary">{u?.name || shortId(row.userId)}</p>
            <p className="break-all text-xs text-secondary">{u?.email || '—'}</p>
          </div>
        );
      },
    },
    {
      key: 'permissions',
      label: 'Permissions',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.permissions || []).map((p) => (
            <PermissionLabel key={p} permission={p} />
          ))}
        </div>
      ),
    },
    {
      key: 'usage',
      label: 'Quota',
      render: (row) => <UsageProgress used={row.usedCount} max={row.maxUsage} />,
    },
    {
      key: 'time',
      label: 'Countdown / Expiry',
      render: (row) => (
        <div className="space-y-1">
          <LeaseCountdown
            expiresAt={row.expiresAt}
            isTerminal={row.effectiveState === 'REVOKED' || row.effectiveState === 'EXHAUSTED'}
          />
          <p className="text-[11px] text-secondary">{formatDateTime(row.expiresAt)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Effective Status',
      render: (row) => <StatusBadge status={row.effectiveState} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDetailLease(row)}
            className="inline-flex items-center gap-1 rounded border border-subtle bg-elevated px-2 py-1 text-xs font-medium text-primary hover:opacity-80"
          >
            <Eye className="h-3.5 w-3.5" />
            Details
          </button>
          {row.effectiveState !== 'REVOKED' && (
            <button
              type="button"
              onClick={() => {
                setRevokeTarget(row);
                setRevokeReason('');
                setRevokeError('');
              }}
              className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-500"
            >
              <Ban className="h-3.5 w-3.5" />
              Revoke
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Access Leases"
        description="Monitor granted time- and usage-bound leases and revoke active access immediately when needed."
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by effective lease state"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Effective States</option>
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
        emptyDescription="Approved access requests create leases that appear here."
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadLeases(p)}
      />

      <Modal
        open={Boolean(detailLease)}
        onClose={() => setDetailLease(null)}
        title="Lease Details"
        subtitle={detailLease ? `ID: ${getId(detailLease)}` : ''}
      >
        {detailLease && (
          <dl className="divide-y divide-subtle text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Effective Status</dt>
              <dd><StatusBadge status={detailLease.effectiveState} /></dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Resource</dt>
              <dd className="text-primary">{detailLease.resource?.name || detailLease.resourceId}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Starts At</dt>
              <dd className="text-primary">{formatDateTime(detailLease.startsAt)}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Expires At</dt>
              <dd className="text-primary">{formatDateTime(detailLease.expiresAt)}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Usage</dt>
              <dd className="text-primary">
                {detailLease.usedCount} / {detailLease.maxUsage} ({detailLease.remainingUsage} remaining)
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Last Used</dt>
              <dd className="text-primary">{formatDateTime(detailLease.lastUsedAt)}</dd>
            </div>
            {detailLease.revokedAt && (
              <>
                <div className="flex justify-between py-2.5">
                  <dt className="text-secondary">Revoked At</dt>
                  <dd className="text-red-400">{formatDateTime(detailLease.revokedAt)}</dd>
                </div>
                <div className="py-2.5">
                  <dt className="text-secondary">Revocation Reason</dt>
                  <dd className="mt-1 break-words text-primary">{detailLease.revocationReason}</dd>
                </div>
              </>
            )}
          </dl>
        )}
      </Modal>

      <ConfirmationDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
        title="Revoke Access Lease"
        confirmLabel="Revoke Lease"
        confirmTone="danger"
        loading={revoking}
        message="Revoking this lease immediately blocks all subsequent protected operations. It does not cancel operations already admitted or remove information already delivered."
      >
        {revokeError && (
          <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
            {revokeError}
          </p>
        )}
        <FormField id="revoke-reason" label="Revocation Reason" required>
          <textarea
            id="revoke-reason"
            rows={3}
            maxLength={500}
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="e.g., Maintenance window complete; revoking access early."
            className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
          />
        </FormField>
      </ConfirmationDialog>
    </div>
  );
}
