export function getId(doc) {
  if (!doc) return '';
  return doc._id || doc.id || '';
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatCountdown(remainingSeconds) {
  if (typeof remainingSeconds !== 'number' || remainingSeconds <= 0) {
    return '00:00';
  }
  const hrs = Math.floor(remainingSeconds / 3600);
  const mins = Math.floor((remainingSeconds % 3600) / 60);
  const secs = remainingSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function computeRemainingSeconds(expiresAt, nowMs = Date.now()) {
  if (!expiresAt) return 0;
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  return Math.max(0, Math.floor(diffMs / 1000));
}

export function shortId(id) {
  if (!id || typeof id !== 'string') return '—';
  return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}
