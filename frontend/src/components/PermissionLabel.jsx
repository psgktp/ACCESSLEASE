import { Eye, PencilLine } from 'lucide-react';

export function PermissionLabel({ permission }) {
  const upper = String(permission || '').toUpperCase();
  const isUpdate = upper === 'UPDATE';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
        isUpdate
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
          : 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400'
      }`}
    >
      {isUpdate ? (
        <PencilLine className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Eye className="h-3 w-3" aria-hidden="true" />
      )}
      {upper}
    </span>
  );
}
