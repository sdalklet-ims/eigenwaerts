import type { WeekItemStatus } from './types';

/** Haken als SVG, rein dekorativ. Die Bedeutung steht immer als Text daneben. */
export function CheckSymbol({ size = 16 }: { size?: number }) {
  return (
    <svg className="wbk-check" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3.2 8.3 L6.5 11.5 L12.8 4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Status-Symbol als SVG (offen, angefangen, geschafft). Rein dekorativ. */
export function StatusSymbol({ status, size = 22 }: { status: WeekItemStatus; size?: number }) {
  return (
    <svg
      className={`wbk-status wbk-status--${status}`}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {status === 'geschafft' ? (
        <>
          <circle cx="10" cy="10" r="9" fill="var(--color-done)" />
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
          <circle cx="10" cy="10" r="8.2" fill="var(--color-paper)" stroke="currentColor" strokeWidth={2} />
          {status === 'angefangen' ? <path d="M10 1.8 A8.2 8.2 0 0 1 10 18.2 Z" fill="currentColor" /> : null}
        </>
      )}
    </svg>
  );
}

export const STATUS_TEXT: Readonly<Record<WeekItemStatus, string>> = {
  offen: 'offen',
  angefangen: 'angefangen',
  geschafft: 'geschafft',
};
