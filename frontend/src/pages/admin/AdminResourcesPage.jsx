import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Power, RefreshCw, Info } from 'lucide-react';
import {
  createResource,
  listResources,
  updateResource,
} from '../../services/resourceService.js';
import { PROTECTED_RESOURCE_KEYS } from '../../services/protectedResourceService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Modal } from '../../components/Modal.jsx';
import { FormField } from '../../components/FormField.jsx';
import { getId } from '../../utils/formatters.js';

const EMPTY_FORM = {
  key: '',
  name: '',
  description: '',
  allowedPermissions: ['READ'],
  maxDurationMinutes: 60,
  maxUsageLimit: 20,
  isActive: true,
};

export function AdminResourcesPage() {
  const { addToast } = useToast();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingResource, setEditingResource] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listResources();
      setResources(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load resources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const openCreate = () => {
    setEditingResource(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (resource) => {
    setEditingResource(resource);
    setForm({
      key: resource.key,
      name: resource.name,
      description: resource.description,
      allowedPermissions: [...(resource.allowedPermissions || [])],
      maxDurationMinutes: resource.maxDurationMinutes,
      maxUsageLimit: resource.maxUsageLimit,
      isActive: resource.isActive,
    });
    setFormError('');
    setModalOpen(true);
  };

  const togglePermission = (perm) => {
    setForm((prev) => {
      const exists = prev.allowedPermissions.includes(perm);
      return {
        ...prev,
        allowedPermissions: exists
          ? prev.allowedPermissions.filter((p) => p !== perm)
          : [...prev.allowedPermissions, perm],
      };
    });
  };

  const handleSave = async () => {
    setFormError('');
    if (!editingResource && !/^[a-z0-9-]{2,64}$/.test(form.key.trim().toLowerCase())) {
      setFormError('Slug key must be 2–64 lowercase alphanumeric characters or hyphens.');
      return;
    }
    if (form.name.trim().length < 3) {
      setFormError('Resource name must be at least 3 characters.');
      return;
    }
    if (!form.description.trim()) {
      setFormError('Description is required.');
      return;
    }
    if (form.allowedPermissions.length === 0) {
      setFormError('Select at least one allowed permission.');
      return;
    }

    setSaving(true);
    try {
      if (editingResource) {
        await updateResource(getId(editingResource), {
          name: form.name.trim(),
          description: form.description.trim(),
          allowedPermissions: form.allowedPermissions,
          maxDurationMinutes: Number(form.maxDurationMinutes),
          maxUsageLimit: Number(form.maxUsageLimit),
          isActive: form.isActive,
        });
        addToast({ type: 'success', title: 'Resource updated', message: `${form.name} policy saved.` });
      } else {
        await createResource({
          key: form.key.trim().toLowerCase(),
          name: form.name.trim(),
          description: form.description.trim(),
          allowedPermissions: form.allowedPermissions,
          maxDurationMinutes: Number(form.maxDurationMinutes),
          maxUsageLimit: Number(form.maxUsageLimit),
          isActive: form.isActive,
        });
        addToast({ type: 'success', title: 'Resource created', message: `${form.name} added to catalog.` });
      }
      setModalOpen(false);
      await loadResources();
    } catch (err) {
      setFormError(err.message || 'Failed to save resource.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (resource) => {
    try {
      await updateResource(getId(resource), { isActive: !resource.isActive });
      addToast({
        type: resource.isActive ? 'warning' : 'success',
        title: resource.isActive ? 'Resource deactivated' : 'Resource activated',
        message: resource.isActive
          ? `${resource.name} is now inactive; existing leases referencing it will evaluate as UNAVAILABLE.`
          : `${resource.name} is now active.`,
      });
      await loadResources();
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', message: err.message });
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Resource',
      render: (row) => {
        const hasProtectedRoute = PROTECTED_RESOURCE_KEYS.includes(row.key);
        return (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-primary">{row.name}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                  hasProtectedRoute
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-500/15 text-secondary'
                }`}
              >
                {hasProtectedRoute ? 'Protected API Active' : 'Catalog Only'}
              </span>
            </div>
            <p className="font-mono text-xs text-secondary">{row.key}</p>
            <p className="mt-0.5 max-w-sm text-xs text-secondary">{row.description}</p>
          </div>
        );
      },
    },
    {
      key: 'permissions',
      label: 'Allowed Permissions',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.allowedPermissions || []).map((p) => (
            <PermissionLabel key={p} permission={p} />
          ))}
        </div>
      ),
    },
    {
      key: 'limits',
      label: 'Policy Caps',
      render: (row) => (
        <div className="text-xs text-secondary">
          <p>Max Duration: <strong className="text-primary">{row.maxDurationMinutes}m</strong></p>
          <p>Max Usage: <strong className="text-primary">{row.maxUsageLimit} ops</strong></p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(row)}
            className="inline-flex items-center gap-1 rounded border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-primary hover:opacity-80"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => handleToggleActive(row)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold text-white ${
              row.isActive ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {row.isActive ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Resource Management"
        description="Configure resource catalog metadata, permitted operations, and maximum lease policy limits."
        actions={
          <>
            <button
              type="button"
              onClick={loadResources}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New Resource
            </button>
          </>
        }
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" aria-hidden="true" />
        <div>
          <p className="font-semibold text-primary">Catalog Metadata vs. Protected Operations</p>
          <p className="mt-0.5">
            Protected operation endpoints currently back <span className="font-mono text-primary">system-logs</span>,{' '}
            <span className="font-mono text-primary">operational-reports</span>, and{' '}
            <span className="font-mono text-primary">app-config</span>. Creating new catalog entries does not automatically provision protected content routes, and deactivating a resource or removing a permission immediately blocks matching operations on existing leases.
          </p>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadResources} />}

      <DataTable
        columns={columns}
        rows={resources}
        rowKey={(r) => getId(r)}
        loading={loading}
        emptyTitle="No resources configured"
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingResource ? 'Edit Resource Policy' : 'Create Catalog Resource'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingResource ? 'Save Changes' : 'Create Resource'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
              {formError}
            </p>
          )}

          {!editingResource && (
            <FormField id="res-key" label="Resource Slug Key" hint="Lowercase letters, numbers, and hyphens" required>
              <input
                id="res-key"
                type="text"
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                placeholder="billing-exports"
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 font-mono text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>
          )}

          <FormField id="res-name" label="Display Name" required>
            <input
              id="res-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
            />
          </FormField>

          <FormField id="res-desc" label="Description" required>
            <textarea
              id="res-desc"
              rows={2}
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
            />
          </FormField>

          <FormField label="Allowed Permissions" required>
            <div className="flex gap-2">
              {['READ', 'UPDATE'].map((perm) => (
                <label
                  key={perm}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-primary"
                >
                  <input
                    type="checkbox"
                    checked={form.allowedPermissions.includes(perm)}
                    onChange={() => togglePermission(perm)}
                  />
                  {perm}
                </label>
              ))}
            </div>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="res-dur" label="Max Duration (min)" hint="1–1440" required>
              <input
                id="res-dur"
                type="number"
                min={1}
                max={1440}
                value={form.maxDurationMinutes}
                onChange={(e) => setForm({ ...form, maxDurationMinutes: e.target.value })}
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>
            <FormField id="res-usage" label="Max Usage Limit" hint="1–1000" required>
              <input
                id="res-usage"
                type="number"
                min={1}
                max={1000}
                value={form.maxUsageLimit}
                onChange={(e) => setForm({ ...form, maxUsageLimit: e.target.value })}
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>
          </div>
        </div>
      </Modal>
    </div>
  );
}
