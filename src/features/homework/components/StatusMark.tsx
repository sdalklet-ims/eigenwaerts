import '../../../styles/homework.css';
import type { PackageStatus } from './types';

export interface StatusMarkProps {
  status: PackageStatus;
  /** Kantenlänge in px. */
  size?: number;
  className?: string;
}

/**
 * Status-Symbol als SVG (○ offen, ◐ angefangen, ✓ geschafft). Die Zeichen ○/◐ sind in
 * Nunito zu klein und zu dünn; als SVG sind sie scharf und gleich groß. Rein dekorativ:
 * der Status steht immer zusätzlich als Text daneben.
 */
export function StatusMark({ status, size = 20, className }: StatusMarkProps) {
  return (
    <svg
      className={`hw-mark hw-mark--${status}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {status === 'geschafft' ? (
        <>
          <circle cx="10" cy="10" r="8.6" fill="var(--color-done)" />
          <path
            d="M5.8 10.4 L8.7 13.2 L14.4 6.9"
            fill="none"
            stroke="var(--color-paper)"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="10" cy="10" r="8" fill="var(--color-paper)" stroke="currentColor" strokeWidth={2} />
          {status === 'angefangen' ? <path d="M10 2 A8 8 0 0 1 10 18 Z" fill="currentColor" /> : null}
        </>
      )}
    </svg>
  );
}
