import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  RefreshCw,
  Play,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  KeyRound,
  Save,
} from 'lucide-react';
import { getLease, listLeases } from '../../services/leaseService.js';
import {
  PROTECTED_RESOURCE_KEYS,
  checkProtectedDenial,
  readProtectedResource,
  updateAppConfig,
} from '../../services/protectedResourceService.js';
import { PageHeader } from '../../components/PageHeader.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { PermissionLabel } from '../../components/PermissionLabel.jsx';
import { UsageProgress } from '../../components/UsageProgress.jsx';
import { LeaseCountdown } from '../../components/LeaseCountdown.jsx';
import { LoadingSpinner } from '../../components/LoadingSpinner.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { FormField } from '../../components/FormField.jsx';
import { formatDateTime, getId, shortId } from '../../utils/formatters.js';
import { getDeniedTestConfig } from '../../utils/workspaceHelpers.js';

export function ProtectedWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryLeaseId = searchParams.get('leaseId') || '';
  const [leases, setLeases] = useState([]);
  const [defaultLeaseId, setDefaultLeaseId] = useState('');
  const [loadingLeases, setLoadingLeases] = useState(true);
  const [leasesError, setLeasesError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingLeases(true);
    setLeasesError('');
    listLeases({ limit: 100 }, { signal: controller.signal }).then((res) => {
      if (controller.signal.aborted) return;
      const items = res.data || [];
      setLeases(items);
      const fallback = items.find((lease) => lease.effectiveState === 'ACTIVE') ?? items[0];
      setDefaultLeaseId(fallback ? getId(fallback) : '');
    }).catch((err) => {
      if (!controller.signal.aborted) setLeasesError(err.message || 'Failed to load leases.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingLeases(false);
    });
    return () => controller.abort();
  }, [reload]);

  const selectedLease = leases.find((lease) => getId(lease) === queryLeaseId) ??
    leases.find((lease) => getId(lease) === defaultLeaseId);
  const selectedLeaseId = selectedLease ? getId(selectedLease) : '';
  const updateLease = useCallback((updated) => {
    setLeases((items) => items.map((lease) => getId(lease) === getId(updated) ? updated : lease));
  }, []);

  return (
    <div>
      <PageHeader
        title="Protected Resource Workspace"
        description="Execute explicit, quota-consuming operations against protected MongoDB records using an active lease."
      />

      {leasesError && <ErrorState message={leasesError} onRetry={() => setReload((value) => value + 1)} />}

      {loadingLeases ? (
        <LoadingSpinner label="Loading your leases..." />
      ) : leases.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No leases available"
          description="Request access to a resource and wait for administrator approval before using the workspace."
          action={
            <Link
              to="/developer/resources"
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Browse Resource Catalog
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-subtle bg-card p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1">
                <label htmlFor="lease-selector" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Selected Lease
                </label>
                <select
                  id="lease-selector"
                  value={selectedLeaseId}
                  onChange={(e) => setSearchParams({ leaseId: e.target.value }, { replace: true })}
                  className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary focus:border-blue-500 focus:outline-none"
                >
                  {leases.map((lease) => (
                    <option key={getId(lease)} value={getId(lease)}>
                      {lease.resource?.name || lease.resourceId} — {lease.effectiveState} ({lease.remainingUsage}/{lease.maxUsage} ops left) [{shortId(getId(lease))}]
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Every admitted operation consumes 1 usage unit immediately.</span>
              </div>
            </div>
          </div>

          {selectedLease && (
            <LeaseWorkspace key={selectedLeaseId} selectedLease={selectedLease} updateLease={updateLease} />
          )}
        </div>
      )}
    </div>
  );
}

function LeaseWorkspace({ selectedLease, updateLease }) {
  const leaseId = getId(selectedLease);
  const resourceKey = selectedLease.resource?.key || '';
  const isSupportedResource = PROTECTED_RESOURCE_KEYS.includes(resourceKey);
  const isActive = selectedLease.effectiveState === 'ACTIVE';
  const hasRead = selectedLease.permissions?.includes('READ');
  const hasUpdate = selectedLease.permissions?.includes('UPDATE');
  const deniedTestConfig = getDeniedTestConfig({ effectiveState: selectedLease.effectiveState, resourceKey });

  const [operating, setOperating] = useState(false);
  const [operationResult, setOperationResult] = useState(null);
  const [authResponse, setAuthResponse] = useState(null);
  const [recordKey, setRecordKey] = useState('runtime-settings');
  const [configRecords, setConfigRecords] = useState([]);
  const [configEdits, setConfigEdits] = useState({});
  const operationController = useRef(null);
  const metadataController = useRef(null);

  useEffect(() => () => {
    operationController.current?.abort();
    metadataController.current?.abort();
  }, []);

  const refreshMetadata = useCallback(async () => {
    metadataController.current?.abort();
    const controller = new AbortController();
    metadataController.current = controller;
    try {
      const { data } = await getLease(leaseId, { signal: controller.signal });
      if (!controller.signal.aborted) updateLease(data);
    } catch {
      // Metadata refresh is optional and never spends a use.
    }
  }, [leaseId, updateLease]);

  const config = { ...configRecords.find((record) => record.recordKey === recordKey)?.payload, ...configEdits };
  const editConfig = (field, value) => setConfigEdits((edits) => ({ ...edits, [field]: value }));

  async function executeOperation(send, onSuccess) {
    if (operationController.current) return;
    const controller = new AbortController();
    operationController.current = controller;
    setOperating(true);
    setOperationResult(null);
    setAuthResponse(null);
    try {
      const res = await send({ signal: controller.signal });
      if (controller.signal.aborted) return;
      onSuccess?.(res.data);
      setAuthResponse({
        status: 200, ok: true, code: 'OK', message: res.message,
        leaseSnapshot: res.data?.lease || null, timestamp: new Date().toISOString(),
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setAuthResponse({
        status: err.status || 0, ok: false, code: err.code || 'ERROR',
        message: err.message, leaseSnapshot: null, timestamp: new Date().toISOString(),
      });
    } finally {
      if (!controller.signal.aborted) {
        await refreshMetadata();
        if (!controller.signal.aborted) {
          operationController.current = null;
          setOperating(false);
        }
      }
    }
  }

  function executeProtectedRead() {
    if (!isActive || !hasRead || !isSupportedResource) return;
    return executeOperation((options) => readProtectedResource(resourceKey, leaseId, options), (data) => {
      const records = data?.records || [];
      setOperationResult({ type: 'read', resourceKey, records });
      if (resourceKey === 'app-config') setConfigRecords(records);
    });
  }

  function executeConfigUpdate(event) {
    event.preventDefault();
    if (!isActive || !hasUpdate || resourceKey !== 'app-config' || !Object.keys(configEdits).length) return;
    return executeOperation((options) => updateAppConfig(leaseId, {
      recordKey, payload: configEdits,
    }, options), (data) => {
      const { record } = data;
      setOperationResult({ type: 'update', resourceKey, record });
      setConfigRecords((records) => [...records.filter((item) => item.recordKey !== record.recordKey), record]);
      setConfigEdits({});
    });
  }

  function executeDeniedTest() {
    if (!deniedTestConfig) return;
    return executeOperation((options) =>
      checkProtectedDenial(deniedTestConfig.targetResourceKey, leaseId, options));
  }

  const explanations = {
    EXPIRED: 'The server expiration timestamp has passed.',
    EXHAUSTED: 'All permitted operations have been consumed.',
    REVOKED: `This lease was revoked (${selectedLease.revocationReason || 'no reason recorded'}).`,
    UNAVAILABLE: 'The target resource is inactive or its policy no longer permits the grant.',
    SCHEDULED: 'This lease has not reached its start time.',
  };

  return (
    <>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={refreshMetadata}
          className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Lease Metadata (0 quota)
        </button>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Lease Info Panel */}
        <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-primary">Lease Information</h2>
            <StatusBadge status={selectedLease.effectiveState} />
          </div>

          <dl className="space-y-3 text-xs">
            <div>
              <dt className="text-secondary">Resource</dt>
              <dd className="mt-0.5 font-semibold text-primary">
                {selectedLease.resource?.name} ({selectedLease.resource?.key})
              </dd>
            </div>
            <div>
              <dt className="text-secondary">Lease ID</dt>
              <dd className="mt-0.5 break-all font-mono text-primary">{getId(selectedLease)}</dd>
            </div>
            <div>
              <dt className="text-secondary">Granted Permissions</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {(selectedLease.permissions || []).map((p) => (
                  <PermissionLabel key={p} permission={p} />
                ))}
              </dd>
            </div>
            <div>
              <dt className="text-secondary">Time Remaining</dt>
              <dd className="mt-1">
                <LeaseCountdown
                  expiresAt={selectedLease.expiresAt}
                  isTerminal={
                    selectedLease.effectiveState === 'REVOKED' ||
                    selectedLease.effectiveState === 'EXHAUSTED' ||
                    selectedLease.effectiveState === 'EXPIRED'
                  }
                  onExpire={refreshMetadata}
                />
                <p className="mt-0.5 text-[11px] text-secondary">
                  Expires {formatDateTime(selectedLease.expiresAt)}
                </p>
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-secondary">Operation Quota</dt>
              <dd>
                <UsageProgress used={selectedLease.usedCount} max={selectedLease.maxUsage} />
              </dd>
            </div>
          </dl>
        </section>

        {/* Operation Controls */}
        <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-1 text-sm font-semibold text-primary">Operation Controls</h2>
          <p className="mb-4 text-xs text-secondary">
            Operations are never triggered automatically. Click an explicit action below to invoke the protected backend API.
          </p>

          {!isActive && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500 dark:text-red-300">
              {explanations[selectedLease.effectiveState]}
            </div>
          )}

          {!isSupportedResource ? (
            <div className="rounded-lg border border-subtle bg-elevated/60 p-4 text-xs text-secondary">
              This catalog resource (<span className="font-mono">{resourceKey}</span>) does not have a protected operation endpoint in the current release. Supported resources are{' '}
              <span className="font-mono">system-logs</span>, <span className="font-mono">operational-reports</span>, and <span className="font-mono">app-config</span>.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={operating || !isActive || !hasRead}
                  onClick={executeProtectedRead}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  {operating
                    ? 'Executing...'
                    : `Read ${selectedLease.resource?.name} (Consumes 1 Quota)`}
                </button>

                {deniedTestConfig && (
                  <button
                    type="button"
                    disabled={operating}
                    onClick={executeDeniedTest}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20 disabled:opacity-40"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {deniedTestConfig.label}
                  </button>
                )}
              </div>

              {resourceKey === 'app-config' && hasUpdate && (
                <form
                  onSubmit={executeConfigUpdate}
                  className="rounded-xl border border-subtle bg-elevated/50 p-4"
                >
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-primary">
                    Update Application Configuration (PATCH)
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="cfg-record" label="Record Key">
                      <select
                        id="cfg-record"
                        value={recordKey}
                        disabled={operating}
                        onChange={(e) => {
                          setRecordKey(e.target.value);
                          setConfigEdits({});
                        }}
                        className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                      >
                        <option value="runtime-settings">runtime-settings</option>
                        <option value="feature-flags">feature-flags</option>
                      </select>
                    </FormField>

                    <FormField id="cfg-loglevel" label="Log Level">
                      <select
                        id="cfg-loglevel"
                        disabled={operating}
                        value={config.logLevel ?? ''}
                        onChange={(e) => editConfig('logLevel', e.target.value)}
                        className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                      >
                        <option value="" disabled>Select a log level</option>
                        <option value="DEBUG">DEBUG</option>
                        <option value="INFO">INFO</option>
                        <option value="WARN">WARN</option>
                        <option value="ERROR">ERROR</option>
                      </select>
                    </FormField>

                    <FormField id="cfg-maxreq" label="Max Request Limit (1–10,000)">
                      <input
                        id="cfg-maxreq"
                        type="number"
                        min={1}
                        max={10000}
                        disabled={operating}
                        value={config.maxRequestLimit ?? ''}
                        onChange={(e) => editConfig('maxRequestLimit', e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                      />
                    </FormField>

                    <div className="flex flex-col justify-center gap-2 pt-4">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-primary">
                        <input
                          type="checkbox"
                          disabled={operating}
                          checked={config.maintenanceMode ?? false}
                          onChange={(e) => editConfig('maintenanceMode', e.target.checked)}
                        />
                        Maintenance Mode Enabled
                      </label>
                      {recordKey === 'feature-flags' && (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-primary">
                          <input
                            type="checkbox"
                            disabled={operating}
                            checked={config.enableStrictAuditView ?? false}
                            onChange={(e) => editConfig('enableStrictAuditView', e.target.checked)}
                          />
                          Enable Strict Audit View
                        </label>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={operating || !isActive || !Object.keys(configEdits).length || configEdits.maxRequestLimit === ''}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Update Configuration (Consumes 1 Quota)
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Authorization Response Panel */}
      {authResponse && (
        <section
          aria-live="polite"
          className={`rounded-xl border p-4 shadow-sm ${
            authResponse.ok
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : 'border-red-500/40 bg-red-500/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {authResponse.ok ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <span className="text-sm font-bold text-primary">
                HTTP {authResponse.status} — {authResponse.code}
              </span>
            </div>
            <span className="text-[11px] text-secondary">
              {formatDateTime(authResponse.timestamp)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-primary">{authResponse.message}</p>
          {authResponse.leaseSnapshot && (
            <p className="mt-1 font-mono text-[11px] text-secondary">
              Post-admission snapshot: remainingUsage={authResponse.leaseSnapshot.remainingUsage}
            </p>
          )}
        </section>
      )}

      {/* Resource Result Panel */}
      {operationResult && (
        <section className="rounded-xl border border-subtle bg-card p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-primary">
            Protected Resource Output ({operationResult.resourceKey})
          </h2>

          {operationResult.type === 'update' && operationResult.record && (
            <div className="rounded-lg border border-subtle bg-elevated/50 p-4 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-primary">
                  {operationResult.record.title} ({operationResult.record.recordKey})
                </span>
                <span className="font-mono text-secondary">
                  v{operationResult.record.version} · Updated {formatDateTime(operationResult.record.updatedAt)}
                </span>
              </div>
              <pre className="overflow-x-auto rounded bg-app p-3 font-mono text-[11px] text-primary">
                {JSON.stringify(operationResult.record.payload, null, 2)}
              </pre>
            </div>
          )}

          {operationResult.type === 'read' && (
            <div className="space-y-3">
              {(operationResult.records || []).map((rec) => (
                <div
                  key={rec.recordKey}
                  className="rounded-lg border border-subtle bg-elevated/50 p-4 text-xs"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-primary">{rec.title}</span>
                      <span className="ml-2 font-mono text-[11px] text-secondary">
                        {rec.recordKey}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-secondary">
                      v{rec.version} · {formatDateTime(rec.updatedAt)}
                    </span>
                  </div>
                  <pre className="overflow-x-auto rounded bg-app p-3 font-mono text-[11px] text-primary">
                    {JSON.stringify(rec.payload, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
