import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({ page = 1, limit = 20, total = 0, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit && page === 1) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-secondary">
      <span>
        Page <strong className="text-primary">{page}</strong> of{' '}
        <strong className="text-primary">{totalPages}</strong> ({total} total)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-card px-2.5 py-1.5 font-medium text-primary hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-card px-2.5 py-1.5 font-medium text-primary hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
