import { Modal } from './Modal.jsx';

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmTone = 'danger',
  loading = false,
  children,
}) {
  const toneClasses =
    confirmTone === 'danger'
      ? 'bg-red-600 hover:bg-red-500 text-white'
      : 'bg-blue-600 hover:bg-blue-500 text-white';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-primary hover:opacity-90 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 ${toneClasses}`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </>
      }
    >
      {message && <p className="text-sm text-secondary">{message}</p>}
      {children && <div className="mt-3">{children}</div>}
    </Modal>
  );
}
