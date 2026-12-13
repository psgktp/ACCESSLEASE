import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X, Eye, Search, RefreshCw } from 'lucide-react';
import {
  approveAccessRequest,
  listAccessRequests,
  rejectAccessRequest,
} from '../../services/requestService.js';
import { listResources } from '../../services/resourceService.js';
import { listUsers } from '../../services/userService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Modal } from '../../components/Modal.jsx';
import { FormField } from '../../components/FormField.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';

export function AdminRequestsPage() {
  const { addToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [resourcesMap, setResourcesMap] = useState({});
  const [usersMap, setUsersMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detailReq, setDetailReq] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

  const [approvedPermissions, setApprovedPermissions] = useState([]);
  const [approvedDurationMinutes, setApprovedDurationMinutes] = useState(30);
  const [approvedMaxUsage, setApprovedMaxUsage] = useState(5);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const loadLookups = useCallback(async () => {
    try {
      const [resRes, userRes] = await Promise.all([
        listResources(),
        listUsers({ page: 1, limit: 100 }),
      ]);
      const rMap = {};
      for (const r of resRes.data || []) rMap[getId(r)] = r;
      setResourcesMap(rMap);

      const uMap = {};
      for (const u of userRes.data || []) uMap[getId(u)] = u;
      setUsersMap(uMap);
    } catch {
      // Non-fatal fallback to IDs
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
        setError(err.message || 'Failed to load access requests.');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter],
  );

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadRequests(1);
  }, [loadRequests]);

  const filteredRequests = useMemo(() => {
    if (!searchTerm.trim()) return requests;
    const q = searchTerm.trim().toLowerCase();
    return requests.filter((req) => {
      const user = usersMap[req.userId];
      const resource = resourcesMap[req.resourceId];
      return (
        (user?.name || '').toLowerCase().includes(q) ||
        (user?.email || '').toLowerCase().includes(q) ||
        (resource?.name || '').toLowerCase().includes(q) ||
        (req.reason || '').toLowerCase().includes(q)
      );
    });
  }, [requests, searchTerm, usersMap, resourcesMap]);

  const openApproveModal = (req) => {
    setApproveTarget(req);
    setApprovedPermissions([...(req.requestedPermissions || [])]);
    setApprovedDurationMinutes(req.requestedDurationMinutes);
    setApprovedMaxUsage(req.requestedMaxUsage);
    setReviewNote('');
    setModalError('');
  };

  const openRejectModal = (req) => {
    setRejectTarget(req);
    setReviewNote('');
    setModalError('');
  };

  const togglePermission = (perm) => {
    setApprovedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleApprove = async () => {
    if (!approveTarget) return;
    setModalError('');

    if (approvedPermissions.length === 0) {
      setModalError('Select at least one permission to grant.');
      return;
    }
    const dur = Number(approvedDurationMinutes);
    const usage = Number(approvedMaxUsage);
    if (!Number.isInteger(dur) || dur < 1 || dur > approveTarget.requestedDurationMinutes) {
      setModalError(
        `Duration must be a whole number between 1 and ${approveTarget.requestedDurationMinutes} minutes.`,
      );
      return;
    }
    if (!Number.isInteger(usage) || usage < 1 || usage > approveTarget.requestedMaxUsage) {
      setModalError(
        `Usage limit must be a whole number between 1 and ${approveTarget.requestedMaxUsage}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        approvedPermissions,
        approvedDurationMinutes: dur,
        approvedMaxUsage: usage,
      };
      if (reviewNote.trim()) payload.reviewNote = reviewNote.trim();

      const res = await approveAccessRequest(getId(approveTarget), payload);
      addToast({
        type: 'success',
        title: 'Request approved',
        message: `Lease ${shortId(getId(res.data?.lease))} is now active.`,
      });
      setApproveTarget(null);
      await loadRequests(meta.page);
    } catch (err) {
      setModalError(err.message || 'Approval failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setModalError('');
    if (!reviewNote.trim()) {
      setModalError('A rejection reason is required.');
      return;
    }

    setSubmitting(true);
    try {
      await rejectAccessRequest(getId(rejectTarget), reviewNote.trim());
      addToast({
        type: 'info',
        title: 'Request rejected',
        message: 'The developer has been notified via request status.',
      });
      setRejectTarget(null);
      await loadRequests(meta.page);
    } catch (err) {
      setModalError(err.message || 'Rejection failed.');
    } finally {
      setSubmitting(false);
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
      key: 'requester',
      label: 'Requester',
      render: (row) => {
        const u = usersMap[row.userId];
        return (
          <div className="min-w-[140px]">
            <p className="font-medium text-primary">{u?.name || shortId(row.userId)}</p>
            <p className="break-all text-xs text-secondary">{u?.email || '—'}</p>
          </div>
        );
      },
    },
    {
      key: 'requested',
      label: 'Requested Terms',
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
      key: 'reason',
      label: 'Reason',
      render: (row) => <p className="max-w-xs break-words text-xs text-secondary">{row.reason}</p>,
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
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDetailReq(row)}
            className="inline-flex items-center gap-1 rounded border border-subtle bg-elevated px-2 py-1 text-xs font-medium text-primary hover:opacity-80"
          >
            <Eye className="h-3.5 w-3.5" />
            Details
          </button>
          {row.status === 'PENDING' && (
            <>
              <button
                type="button"
                onClick={() => openApproveModal(row)}
                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => openRejectModal(row)}
                className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-500"
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const approveResource = approveTarget ? resourcesMap[approveTarget.resourceId] : null;
  const approveUser = approveTarget ? usersMap[approveTarget.userId] : null;

  return (
    <div>
      <PageHeader
        title="Access Requests"
        description="Review developer requests, adjust granted privileges or limits, and issue temporary leases."
        actions={
          <button
            type="button"
            onClick={() => loadRequests(meta.page)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by requester, resource, or reason..."
            className="w-full rounded-lg border border-subtle bg-card py-2 pl-9 pr-3 text-sm text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by request status"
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
        rows={filteredRequests}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No access requests found"
        emptyDescription="Requests submitted by developers will appear here for review."
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadRequests(p)}
      />

      <Modal
        open={Boolean(detailReq)}
        onClose={() => setDetailReq(null)}
        title="Access Request Details"
        subtitle={detailReq ? `ID: ${getId(detailReq)}` : ''}
      >
        {detailReq && (
          <dl className="divide-y divide-subtle text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Status</dt>
              <dd><StatusBadge status={detailReq.status} /></dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Requester</dt>
              <dd className="text-right text-primary">
                {usersMap[detailReq.userId]?.name || detailReq.userId}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Resource</dt>
              <dd className="text-right text-primary">
                {resourcesMap[detailReq.resourceId]?.name || detailReq.resourceId}
              </dd>
            </div>
            <div className="py-2.5">
              <dt className="text-secondary">Reason</dt>
              <dd className="mt-1 break-words text-primary">{detailReq.reason}</dd>
            </div>
            {detailReq.approvedTerms && (
              <div className="py-2.5">
                <dt className="text-secondary">Approved Terms</dt>
                <dd className="mt-1 text-primary">
                  {detailReq.approvedTerms.permissions?.join(', ')} ·{' '}
                  {detailReq.approvedTerms.durationMinutes}m · {detailReq.approvedTerms.maxUsage} ops
                </dd>
              </div>
            )}
            {detailReq.reviewNote && (
              <div className="py-2.5">
                <dt className="text-secondary">Review Note</dt>
                <dd className="mt-1 break-words text-primary">{detailReq.reviewNote}</dd>
              </div>
            )}
            <div className="flex justify-between py-2.5">
              <dt className="text-secondary">Linked Lease</dt>
              <dd className="font-mono text-primary">{detailReq.leaseId || 'None'}</dd>
            </div>
          </dl>
        )}
      </Modal>

      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Approve Access Request"
        subtitle={
          approveTarget
            ? `${approveUser?.name || approveTarget.userId} → ${approveResource?.name || approveTarget.resourceId}`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setApproveTarget(null)}
              disabled={submitting}
              className="rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApprove}
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? 'Approving...' : 'Approve & Grant Lease'}
            </button>
          </>
        }
      >
        {approveTarget && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-elevated/70 p-3 text-xs text-secondary">
              <p>
                <strong className="text-primary">Requested:</strong>{' '}
                {approveTarget.requestedPermissions.join(', ')} ·{' '}
                {approveTarget.requestedDurationMinutes}m · {approveTarget.requestedMaxUsage} ops
              </p>
              {approveResource && (
                <p className="mt-1">
                  <strong className="text-primary">Resource Policy Caps:</strong>{' '}
                  {approveResource.allowedPermissions.join(', ')} · max{' '}
                  {approveResource.maxDurationMinutes}m · max {approveResource.maxUsageLimit} ops
                </p>
              )}
            </div>

            {modalError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
                {modalError}
              </p>
            )}

            <FormField label="Approved Permissions (subset of requested)" required>
              <div className="flex flex-wrap gap-2">
                {approveTarget.requestedPermissions.map((perm) => (
                  <label
                    key={perm}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-primary"
                  >
                    <input
                      type="checkbox"
                      checked={approvedPermissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                      className="rounded border-subtle text-blue-600 focus:ring-blue-500"
                    />
                    {perm}
                  </label>
                ))}
              </div>
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                id="approve-duration"
                label="Duration (minutes)"
                hint={`1–${approveTarget.requestedDurationMinutes}m`}
                required
              >
                <input
                  id="approve-duration"
                  type="number"
                  min={1}
                  max={approveTarget.requestedDurationMinutes}
                  value={approvedDurationMinutes}
                  onChange={(e) => setApprovedDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
                />
              </FormField>

              <FormField
                id="approve-usage"
                label="Max Operations"
                hint={`1–${approveTarget.requestedMaxUsage} ops`}
                required
              >
                <input
                  id="approve-usage"
                  type="number"
                  min={1}
                  max={approveTarget.requestedMaxUsage}
                  value={approvedMaxUsage}
                  onChange={(e) => setApprovedMaxUsage(Number(e.target.value))}
                  className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
                />
              </FormField>
            </div>

            <FormField id="approve-note" label="Review Note (optional)">
              <textarea
                id="approve-note"
                rows={2}
                maxLength={500}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Approved for bounded troubleshooting."
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Access Request"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              disabled={submitting}
              className="rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleReject}
              disabled={submitting}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {submitting ? 'Rejecting...' : 'Confirm Rejection'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {modalError && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
              {modalError}
            </p>
          )}
          <FormField id="reject-note" label="Rejection Reason" required>
            <textarea
              id="reject-note"
              rows={3}
              maxLength={500}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Provide a clear reason for rejecting this request..."
              className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
