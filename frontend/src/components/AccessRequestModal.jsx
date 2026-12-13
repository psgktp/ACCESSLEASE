import { useEffect, useState } from 'react';
import { Modal } from './Modal.jsx';
import { FormField } from './FormField.jsx';
import { PermissionLabel } from './PermissionLabel.jsx';
import { createAccessRequest } from '../services/requestService.js';
import { getId } from '../utils/formatters.js';

export function AccessRequestModal({ resource, open, onClose, onSubmitted }) {
  const [permissions, setPermissions] = useState([]);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [maxUsage, setMaxUsage] = useState(5);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resource && open) {
      setPermissions(resource.allowedPermissions?.includes('READ') ? ['READ'] : [...(resource.allowedPermissions || [])]);
      setDurationMinutes(Math.min(30, resource.maxDurationMinutes || 30));
      setMaxUsage(Math.min(5, resource.maxUsageLimit || 5));
      setReason('');
      setError('');
    }
  }, [resource, open]);

  const togglePermission = (perm) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!resource || submitting) return;
    setError('');

    if (permissions.length === 0) {
      setError('Select at least one permission.');
      return;
    }
    const dur = Number(durationMinutes);
    const usage = Number(maxUsage);
    if (!Number.isInteger(dur) || dur < 1 || dur > resource.maxDurationMinutes) {
      setError(`Duration must be a whole number between 1 and ${resource.maxDurationMinutes} minutes.`);
      return;
    }
    if (!Number.isInteger(usage) || usage < 1 || usage > resource.maxUsageLimit) {
      setError(`Usage limit must be a whole number between 1 and ${resource.maxUsageLimit} operations.`);
      return;
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10 || trimmedReason.length > 500) {
      setError('Reason must be between 10 and 500 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await createAccessRequest({
        resourceId: getId(resource),
        requestedPermissions: permissions,
        requestedDurationMinutes: dur,
        requestedMaxUsage: usage,
        reason: trimmedReason,
      });
      if (onSubmitted) onSubmitted();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit access request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request Temporary Access"
      subtitle={resource ? `${resource.name} (${resource.key})` : ''}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-primary"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="access-request-form"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </>
      }
    >
      {resource && (
        <form id="access-request-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg bg-elevated/70 p-3 text-xs text-secondary">
            <p className="font-semibold text-primary">Resource Policy Limits</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {(resource.allowedPermissions || []).map((p) => (
                <PermissionLabel key={p} permission={p} />
              ))}
              <span>· Max {resource.maxDurationMinutes}m</span>
              <span>· Max {resource.maxUsageLimit} ops</span>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
              {error}
            </p>
          )}

          <FormField label="Requested Permissions" required>
            <div className="flex flex-wrap gap-2">
              {(resource.allowedPermissions || []).map((perm) => (
                <label
                  key={perm}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-primary"
                >
                  <input
                    type="checkbox"
                    checked={permissions.includes(perm)}
                    onChange={() => togglePermission(perm)}
                  />
                  {perm}
                </label>
              ))}
            </div>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField
              id="req-duration"
              label="Duration (minutes)"
              hint={`1–${resource.maxDurationMinutes}m`}
              required
            >
              <input
                id="req-duration"
                type="number"
                min={1}
                max={resource.maxDurationMinutes}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>

            <FormField
              id="req-usage"
              label="Max Operations"
              hint={`1–${resource.maxUsageLimit} ops`}
              required
            >
              <input
                id="req-usage"
                type="number"
                min={1}
                max={resource.maxUsageLimit}
                value={maxUsage}
                onChange={(e) => setMaxUsage(Number(e.target.value))}
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
              />
            </FormField>
          </div>

          <FormField
            id="req-reason"
            label="Justification Reason"
            hint="10–500 characters explaining why temporary access is needed."
            required
          >
            <textarea
              id="req-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Inspect fictional system logs to verify release telemetry."
              className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
}
