import { useCallback, useEffect, useMemo, useState } from 'react';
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

export function ProtectedWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryLeaseId = searchParams.get('leaseId') || '';

  const [leases, setLeases] = useState([]);
  const [selectedLeaseId, setSelectedLeaseId] = useState(queryLeaseId);
  const [selectedLease, setSelectedLease] = useState(null);
  const [loadingLeases, setLoadingLeases] = useState(true);
  const [leasesError, setLeasesError] = useState('');

  const [operating, setOperating] = useState(false);
  const [operationResult, setOperationResult] = useState(null);
  const [authResponse, setAuthResponse] = useState(null);

  // Config update form state (for app-config UPDATE)
  const [recordKey, setRecordKey] = useState('runtime-settings');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [logLevel, setLogLevel] = useState('INFO');
  const [maxRequestLimit, setMaxRequestLimit] = useState(120);
  const [enableStrictAuditView, setEnableStrictAuditView] = useState(true);

  const loadLeases = useCallback(async () => {
    setLoadingLeases(true);
    setLeasesError('');
    try {
      const res = await listLeases({ limit: 100 });
      const items = res.data || [];
      setLeases(items);

      if (items.length > 0) {
        const match =
          items.find((l) => getId(l) === queryLeaseId) ||
          items.find((l) => l.effectiveState === 'ACTIVE') ||
          items[0];
        const nextId = getId(match);
        setSelectedLeaseId(nextId);
        setSelectedLease(match);
      } else {
        setSelectedLeaseId('');
        setSelectedLease(null);
      }
    } catch (err) {
      setLeasesError(err.message || 'Failed to load leases.');
    } finally {
      setLoadingLeases(false);
    }
  }, [queryLeaseId]);

  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

  const refreshSelectedLeaseMetadata = useCallback(async (leaseId) => {
    if (!leaseId) return;
    try {
      const res = await getLease(leaseId);
      const updated = res.data;
      setSelectedLease(updated);
      setLeases((prev) => prev.map((l) => (getId(l) === leaseId ? updated : l)));
    } catch {
      // Non-fatal metadata refresh
    }
  }, []);

  const handleSelectLease = (nextId) => {
    setSelectedLeaseId(nextId);
    const found = leases.find((l) => getId(l) === nextId) || null;
    setSelectedLease(found);
    setOperationResult(null);
    setAuthResponse(null);
    setSearchParams(nextId ? { leaseId: nextId } : {}, { replace: true });
  };

  const resourceKey = selectedLease?.resource?.key || '';
  const isSupportedResource = PROTECTED_RESOURCE_KEYS.includes(resourceKey);
  const isActive = selectedLease?.effectiveState === 'ACTIVE';
  const hasRead = selectedLease?.permissions?.includes('READ');
  const hasUpdate = selectedLease?.permissions?.includes('UPDATE');

  const syncConfigFormFromRecords = (records) => {
    const target = (records || []).find((r) => r.recordKey === recordKey) || records?.[0];
    if (target?.payload) {
      if (typeof target.payload.maintenanceMode === 'boolean') {
        setMaintenanceMode(target.payload.maintenanceMode);
      }
      if (target.payload.logLevel) setLogLevel(target.payload.logLevel);
      if (typeof target.payload.maxRequestLimit === 'number') {
        setMaxRequestLimit(target.payload.maxRequestLimit);
      }
      if (typeof target.payload.enableStrictAuditView === 'boolean') {
        setEnableStrictAuditView(target.payload.enableStrictAuditView);
      }
    }
  };

  const executeProtectedRead = async () => {
    if (!selectedLease || !isSupportedResource || operating) return;
    setOperating(true);
    try {
      const res = await readProtectedResource(resourceKey, getId(selectedLease));
      setOperationResult({
        type: 'read',
        resourceKey,
        records: res.data?.records || [],
      });
      if (resourceKey === 'app-config') {
        syncConfigFormFromRecords(res.data?.records);
      }
      setAuthResponse({
        status: 200,
        ok: true,
        code: 'OK',
        message: res.message || 'Protected read admitted and completed.',
        leaseSnapshot: res.data?.lease || null,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setAuthResponse({
        status: err.status || 0,
        ok: false,
        code: err.code || 'ERROR',
        message: err.message,
        leaseSnapshot: null,
        timestamp: new Date().toISOString(),
      });
    } finally {
      await refreshSelectedLeaseMetadata(getId(selectedLease));
      setOperating(false);
    }
  };

  const executeConfigUpdate = async (e) => {
    e.preventDefault();
    if (!selectedLease || operating) return;
    setOperating(true);

    const payload = {
      maintenanceMode: Boolean(maintenanceMode),
      logLevel,
      maxRequestLimit: Number(maxRequestLimit),
    };
    if (recordKey === 'feature-flags') {
      payload.enableStrictAuditView = Boolean(enableStrictAuditView);
    }

    try {
      const res = await updateAppConfig(getId(selectedLease), { recordKey, payload });
      setOperationResult({
        type: 'update',
        resourceKey: 'app-config',
        record: res.data?.record,
      });
      setAuthResponse({
        status: 200,
        ok: true,
        code: 'OK',
        message: res.message || 'Configuration updated and 1 usage unit consumed.',
        leaseSnapshot: res.data?.lease || null,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setAuthResponse({
        status: err.status || 0,
        ok: false,
        code: err.code || 'ERROR',
        message: err.message,
        leaseSnapshot: null,
        timestamp: new Date().toISOString(),
      });
    } finally {
      await refreshSelectedLeaseMetadata(getId(selectedLease));
      setOperating(false);
    }
  };

  const executeDeniedTest = async () => {
    if (!selectedLease || operating) return;
    setOperating(true);
    try {
      let res;
      if (!hasUpdate) {
        // Real backend request testing UPDATE without UPDATE permission (or inactive lease)
        res = await updateAppConfig(getId(selectedLease), {
          recordKey: 'runtime-settings',
          payload: { logLevel: 'INFO' },
        });
      } else {
        // Inactive/expired/exhausted/revoked lease READ test
        res = await readProtectedResource(
          isSupportedResource ? resourceKey : 'app-config',
          getId(selectedLease),
        );
      }
      setAuthResponse({
        status: 200,
        ok: true,
        code: 'OK',
        message: res.message || 'Operation unexpectedly succeeded.',
        leaseSnapshot: res.data?.lease || null,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setAuthResponse({
        status: err.status || 0,
        ok: false,
        code: err.code || 'DENIED',
        message: err.message,
        leaseSnapshot: null,
        timestamp: new Date().toISOString(),
      });
    } finally {
      await refreshSelectedLeaseMetadata(getId(selectedLease));
      setOperating(false);
    }
  };

  const inactiveExplanation = useMemo(() => {
    if (!selectedLease) return '';
    switch (selectedLease.effectiveState) {
      case 'EXPIRED':
        return 'This lease has passed its server expiration timestamp. Subsequent requests are denied with LEASE_EXPIRED.';
      case 'EXHAUSTED':
        return 'All permitted operations have been consumed. Subsequent requests are denied with LEASE_EXHAUSTED.';
      case 'REVOKED':
        return `This lease was revoked by an administrator (${selectedLease.revocationReason || 'no reason recorded'}). Revocation blocks subsequent access; it does not retroactively erase previously delivered data.`;
      case 'UNAVAILABLE':
        return 'The target resource is currently inactive or no longer permits the granted operations.';
      case 'SCHEDULED':
        return 'This lease has not reached its start time yet.';
      default:
        return '';
    }
  }, [selectedLease]);

  return (
    <div>
      <PageHeader
        title="Protected Resource Workspace"
        description="Execute explicit, quota-consuming operations against protected MongoDB records using an active lease."
        actions={
          selectedLease && (
            <button
              type="button"
              onClick={() => refreshSelectedLeaseMetadata(getId(selectedLease))}
              className="inline-flex items-center gap-2 rounded-lg border border-subtle bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-elevated"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Lease Metadata (0 quota)
            </button>
          )
        }
      />

      {leasesError && <ErrorState message={leasesError} onRetry={loadLeases} />}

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
                  onChange={(e) => handleSelectLease(e.target.value)}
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
            <>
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
                            selectedLease.effectiveState === 'EXHAUSTED'
                          }
                          onExpire={() => refreshSelectedLeaseMetadata(getId(selectedLease))}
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
                      {inactiveExplanation}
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

                        {(!hasUpdate || !isActive) && (
                          <button
                            type="button"
                            disabled={operating}
                            onClick={executeDeniedTest}
                            className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20 disabled:opacity-40"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {!hasUpdate
                              ? 'Test Denied UPDATE (Real Backend Check)'
                              : 'Test Denied Request on Inactive Lease'}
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
                                onChange={(e) => setRecordKey(e.target.value)}
                                className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                              >
                                <option value="runtime-settings">runtime-settings</option>
                                <option value="feature-flags">feature-flags</option>
                              </select>
                            </FormField>

                            <FormField id="cfg-loglevel" label="Log Level">
                              <select
                                id="cfg-loglevel"
                                value={logLevel}
                                onChange={(e) => setLogLevel(e.target.value)}
                                className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                              >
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
                                value={maxRequestLimit}
                                onChange={(e) => setMaxRequestLimit(Number(e.target.value))}
                                className="w-full rounded-lg border border-subtle bg-card px-3 py-2 text-xs text-primary"
                              />
                            </FormField>

                            <div className="flex flex-col justify-center gap-2 pt-4">
                              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-primary">
                                <input
                                  type="checkbox"
                                  checked={maintenanceMode}
                                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                                />
                                Maintenance Mode Enabled
                              </label>
                              {recordKey === 'feature-flags' && (
                                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-primary">
                                  <input
                                    type="checkbox"
                                    checked={enableStrictAuditView}
                                    onChange={(e) => setEnableStrictAuditView(e.target.checked)}
                                  />
                                  Enable Strict Audit View
                                </label>
                              )}
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={operating || !isActive}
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
          )}
        </div>
      )}
    </div>
  );
}
