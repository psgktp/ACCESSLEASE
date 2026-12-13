export function UsageProgress({ used = 0, max = 1 }) {
  const safeMax = Math.max(1, Number(max) || 1);
  const safeUsed = Math.max(0, Math.min(Number(used) || 0, safeMax));
  const remaining = Math.max(0, safeMax - safeUsed);
  const percent = Math.round((safeUsed / safeMax) * 100);

  let barColor = 'bg-emerald-500';
  if (percent >= 100) {
    barColor = 'bg-amber-500';
  } else if (percent >= 75) {
    barColor = 'bg-blue-500';
  }

  return (
    <div className="w-full min-w-[120px]">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-primary">
          {safeUsed} / {safeMax} used
        </span>
        <span className="text-secondary">{remaining} left</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-elevated"
        role="progressbar"
        aria-valuenow={safeUsed}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-label={`Usage ${safeUsed} of ${safeMax}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
