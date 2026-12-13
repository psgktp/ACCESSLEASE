import {
  CheckCircle2,
  Clock,
  XCircle,
  Ban,
  AlertTriangle,
  ShieldAlert,
  CalendarClock,
  CircleSlash,
} from 'lucide-react';

const STATUS_MAP = {
  ACTIVE: {
    label: 'Active',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  APPROVED: {
    label: 'Approved',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  SUCCESS: {
    label: 'Success',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  PENDING: {
    label: 'Pending',
    classes: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    icon: Clock,
  },
  EXHAUSTED: {
    label: 'Exhausted',
    classes: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    icon: AlertTriangle,
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
    icon: Clock,
  },
  SCHEDULED: {
    label: 'Scheduled',
    classes: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
    icon: CalendarClock,
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    classes: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
    icon: CircleSlash,
  },
  REVOKED: {
    label: 'Revoked',
    classes: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
    icon: Ban,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
    icon: XCircle,
  },
  DENIED: {
    label: 'Denied',
    classes: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
    icon: ShieldAlert,
  },
  FAILURE: {
    label: 'Failure',
    classes: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
    icon: XCircle,
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
    icon: CircleSlash,
  },
  ADMIN: {
    label: 'Admin',
    classes: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
    icon: null,
  },
  DEVELOPER: {
    label: 'Developer',
    classes: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
    icon: null,
  },
  INACTIVE: {
    label: 'Disabled',
    classes: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
    icon: Ban,
  },
};

export function StatusBadge({ status, label }) {
  const key = String(status || '').toUpperCase();
  const config = STATUS_MAP[key] || {
    label: status || 'Unknown',
    classes: 'border-subtle bg-elevated text-secondary',
    icon: null,
  };
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.classes}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label || config.label}</span>
    </span>
  );
}
