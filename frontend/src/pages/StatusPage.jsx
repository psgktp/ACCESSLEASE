import { useHealthCheck } from '../hooks/useHealthCheck.js';

export default function StatusPage() {
  const { health, loading, error, refresh } = useHealthCheck();

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">System Connectivity</h2>
            <p className="text-sm text-slate-400">
              Verifies communication between the React frontend, Express API, and MongoDB.
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="px-3.5 py-1.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition"
          >
            {loading ? 'Checking...' : 'Re-check'}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-800/80 bg-rose-950/50 p-4 text-sm text-rose-200">
            <p className="font-medium">Backend unreachable</p>
            <p className="text-rose-300/90 mt-1">{error}</p>
          </div>
        )}

        {health && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">API Status</p>
              <p className="mt-1 text-lg font-semibold text-emerald-400">{health.status}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">MongoDB</p>
              <p className="mt-1 text-lg font-semibold text-emerald-400">
                {health.database?.status || 'unknown'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{health.database?.database}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">Uptime</p>
              <p className="mt-1 text-lg font-semibold text-slate-200">
                {health.uptimeSeconds}s
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
