import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { computeRemainingSeconds, formatCountdown } from '../utils/formatters.js';

/**
 * Displays a live countdown derived from server-provided `expiresAt`.
 * Display only — backend remains authoritative for all authorization checks.
 */
export function LeaseCountdown({ expiresAt, isTerminal = false, onExpire }) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    isTerminal ? 0 : computeRemainingSeconds(expiresAt),
  );
  const expiredNotifiedRef = useRef(false);

  useEffect(() => {
    expiredNotifiedRef.current = false;

    if (isTerminal || !expiresAt) {
      setSecondsLeft(0);
      return undefined;
    }

    const update = () => {
      const next = computeRemainingSeconds(expiresAt);
      setSecondsLeft(next);
      if (next === 0 && !expiredNotifiedRef.current) {
        expiredNotifiedRef.current = true;
        if (onExpire) onExpire();
      }
    };

    update();
    const timerId = window.setInterval(update, 1000);
    return () => window.clearInterval(timerId);
  }, [expiresAt, isTerminal, onExpire]);

  const isLow = !isTerminal && secondsLeft > 0 && secondsLeft <= 120;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
        secondsLeft === 0
          ? 'text-secondary'
          : isLow
            ? 'text-amber-500'
            : 'text-emerald-600 dark:text-emerald-400'
      }`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{isTerminal ? 'Ended' : secondsLeft === 0 ? '00:00 (Expired)' : formatCountdown(secondsLeft)}</span>
    </span>
  );
}
