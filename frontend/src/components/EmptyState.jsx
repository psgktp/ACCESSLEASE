import { Inbox } from 'lucide-react';

export function EmptyState({ icon: Icon = Inbox, title = 'No records found', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-subtle bg-card px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-elevated p-3 text-secondary">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-primary">{title}</h3>
      {description && <p className="mt-1 max-w-md text-xs text-secondary">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
