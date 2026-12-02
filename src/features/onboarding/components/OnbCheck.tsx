import '../../../styles/onboarding.css';

export interface OnbCheckProps {
  /** Kantenlänge in px. */
  size?: number;
  className?: string;
}

/** Grüner Haken als Symbol. Rein dekorativ: der Zustand steht immer als Text oder Beschriftung daneben. */
export function OnbCheck({ size = 22, className }: OnbCheckProps) {
  return (
    <svg
      className={className ? `onb-check ${className}` : 'onb-check'}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="10" cy="10" r="9.2" fill="var(--color-done)" />
      <path
        d="M5.6 10.3 L8.6 13.2 L14.4 6.8"
        fill="none"
        stroke="var(--color-paper)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
