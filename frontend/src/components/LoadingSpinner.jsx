import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-secondary">
      <Loader2 className="h-6 w-6 animate-spin text-blue-500" aria-hidden="true" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
