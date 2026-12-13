import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, Clock, Zap, ArrowRight, RefreshCw } from 'lucide-react';
import { listResources } from '../../services/resourceService.js';
import { PROTECTED_RESOURCE_KEYS } from '../../services/protectedResourceService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { LoadingSpinner } from '../../components/LoadingSpinner.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { AccessRequestModal } from '../../components/AccessRequestModal.jsx';
import { getId } from '../../utils/formatters.js';

export function DeveloperResourcesPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedResource, setSelectedResource] = useState(null);

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listResources();
      setResources(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load resource catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const handleSubmitted = () => {
    addToast({
      type: 'success',
      title: 'Access request submitted',
      message: 'Your request is pending administrator review.',
    });
    navigate('/developer/requests');
  };

  return (
    <div>
      <PageHeader
        title="Resource Catalog"
        description="Browse active protected resources and submit time- and usage-bound access requests."
        actions={
          <button
            type="button"
            onClick={loadResources}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {error && <ErrorState message={error} onRetry={loadResources} />}

      {loading ? (
        <LoadingSpinner label="Loading resource catalog..." />
      ) : resources.length === 0 ? (
        <EmptyState
          icon={Database}
          title="No active resources available"
          description="An administrator must activate a resource before you can request temporary access."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {resources.map((resource) => {
            const isSupported = PROTECTED_RESOURCE_KEYS.includes(resource.key);
            return (
              <article
                key={getId(resource)}
                className="flex flex-col justify-between rounded-xl border border-subtle bg-card p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-primary">{resource.name}</h2>
                      <p className="font-mono text-xs text-secondary">{resource.key}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        isSupported
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-500/15 text-secondary'
                      }`}
                    >
                      {isSupported ? 'Workspace Ready' : 'Catalog Only'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-secondary">
                    {resource.description}
                  </p>

                  <div className="mt-4 space-y-2 border-t border-subtle pt-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-secondary">Allowed Permissions</span>
                      <div className="flex flex-wrap gap-1">
                        {(resource.allowedPermissions || []).map((p) => (
                          <PermissionLabel key={p} permission={p} />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> Max Duration
                      </span>
                      <span className="font-semibold text-primary">{resource.maxDurationMinutes} min</span>
                    </div>
                    <div className="flex items-center justify-between text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5" /> Max Usage
                      </span>
                      <span className="font-semibold text-primary">{resource.maxUsageLimit} operations</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedResource(resource)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  Request Temporary Access
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            );
          })}
        </div>
      )}

      <AccessRequestModal
        resource={selectedResource}
        open={Boolean(selectedResource)}
        onClose={() => setSelectedResource(null)}
        onSubmitted={handleSubmitted}
      />
    </div>
  );
}
