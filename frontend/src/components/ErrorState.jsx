import { AlertCircle, RefreshCw } from 'lucide-react';

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-primary">{title}</h3>
          {message && <p className="mt-0.5 text-xs text-secondary">{message}</p>}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-card px-3 py-1.5 text-xs font-medium text-primary hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
