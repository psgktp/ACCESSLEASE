import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserCheck, UserX } from 'lucide-react';
import { listUsers, updateUserStatus } from '../../services/userService.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ConfirmationDialog } from '../../components/ConfirmationDialog.jsx';
import { formatDateTime, getId } from '../../utils/formatters.js';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [targetUser, setTargetUser] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadUsers = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listUsers({
          page,
          limit: 20,
          role: roleFilter || undefined,
          isActive: statusFilter || undefined,
        });
        setUsers(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: (res.data || []).length });
      } catch (err) {
        setError(err.message || 'Failed to load users.');
      } finally {
        setLoading(false);
      }
    },
    [roleFilter, statusFilter],
  );

  useEffect(() => {
    loadUsers(1);
  }, [loadUsers]);

  const handleConfirmStatus = async () => {
    if (!targetUser) return;
    setUpdating(true);
    try {
      const nextActive = !targetUser.isActive;
      await updateUserStatus(getId(targetUser), nextActive);
      addToast({
        type: nextActive ? 'success' : 'warning',
        title: nextActive ? 'Account activated' : 'Account disabled',
        message: `${targetUser.email} is now ${nextActive ? 'active' : 'disabled'}.`,
      });
      setTargetUser(null);
      await loadUsers(meta.page);
    } catch (err) {
      addToast({ type: 'error', title: 'Status update failed', message: err.message });
    } finally {
      setUpdating(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'User',
      render: (row) => (
        <div>
          <p className="font-medium text-primary">{row.name}</p>
          <p className="break-all font-mono text-xs text-secondary">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      render: (row) => <StatusBadge status={row.role} />,
    },
    {
      key: 'status',
      label: 'Account Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (row) => <span className="text-xs text-secondary">{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'updatedAt',
      label: 'Updated',
      render: (row) => <span className="text-xs text-secondary">{formatDateTime(row.updatedAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isSelf = getId(row) === currentUser?.id;
        return (
          <button
            type="button"
            disabled={isSelf}
            onClick={() => setTargetUser(row)}
            title={isSelf ? 'Administrators cannot deactivate their own account' : ''}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 ${
              row.isActive ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {row.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
            {row.isActive ? 'Deactivate' : 'Activate'}
          </button>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="User Management"
        description="Inspect platform accounts and manage account activation status. Role escalation is strictly disabled."
        actions={
          <button
            type="button"
            onClick={() => loadUsers(meta.page)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <select
          aria-label="Filter by user role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Roles</option>
          <option value="ADMIN">Admin</option>
          <option value="DEVELOPER">Developer</option>
        </select>

        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-subtle bg-card px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Disabled</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadUsers(meta.page)} />}

      <DataTable
        columns={columns}
        rows={users}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No users found"
      />

      <Pagination
        page={meta.page}
        limit={meta.limit}
        total={meta.total}
        onPageChange={(p) => loadUsers(p)}
      />

      <ConfirmationDialog
        open={Boolean(targetUser)}
        onClose={() => setTargetUser(null)}
        onConfirm={handleConfirmStatus}
        title={targetUser?.isActive ? 'Deactivate User Account' : 'Activate User Account'}
        confirmLabel={targetUser?.isActive ? 'Deactivate Account' : 'Activate Account'}
        confirmTone={targetUser?.isActive ? 'danger' : 'primary'}
        loading={updating}
        message={
          targetUser?.isActive
            ? `Disabling ${targetUser.email} immediately prevents them from using existing JWTs or signing in.`
            : `Re-enabling ${targetUser?.email} allows them to authenticate and use the platform again.`
        }
      />
    </div>
  );
}
