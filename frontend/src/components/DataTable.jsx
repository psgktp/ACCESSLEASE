import { LoadingSpinner } from './LoadingSpinner.jsx';
import { EmptyState } from './EmptyState.jsx';

export function DataTable({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = '',
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-subtle bg-card">
        <LoadingSpinner />
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-subtle bg-card shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-subtle text-left text-sm">
          <thead className="bg-elevated/70">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-secondary ${col.headerClassName || ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-subtle">
            {rows.map((row, idx) => (
              <tr key={rowKey ? rowKey(row) : idx} className="hover:bg-elevated/40">
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-3 align-top text-primary ${col.cellClassName || ''}`}>
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
