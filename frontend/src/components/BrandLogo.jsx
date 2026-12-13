import { ShieldCheck } from 'lucide-react';

export function BrandLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="text-base font-bold tracking-tight text-primary">AccessLease</div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-secondary">
            Privileged Access
          </div>
        </div>
      )}
    </div>
  );
}
