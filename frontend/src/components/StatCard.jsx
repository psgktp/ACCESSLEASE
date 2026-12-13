export function StatCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  const toneClasses = {
    default: 'text-blue-500 bg-blue-500/10',
    success: 'text-emerald-500 bg-emerald-500/10',
    warning: 'text-amber-500 bg-amber-500/10',
    danger: 'text-red-500 bg-red-500/10',
  };

  return (
    <div className="rounded-xl border border-subtle bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-secondary">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-primary">{value ?? '—'}</p>
          {hint && <p className="mt-1 text-xs text-secondary">{hint}</p>}
        </div>
        {Icon && (
          <div className={`rounded-lg p-2.5 ${toneClasses[tone] || toneClasses.default}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
