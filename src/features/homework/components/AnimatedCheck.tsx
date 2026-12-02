import '../../../styles/homework.css';

export interface AnimatedCheckProps {
  checked: boolean;
  /** Kantenlänge in px. */
  size?: number;
  /** false: ohne Zeichnen-Bewegung (z. B. beim Neuladen schon geschaffter Pakete). */
  animate?: boolean;
}

/**
 * Handgezeichnetes Häkchen. Wird es gesetzt, zeichnet es sich einmal in ~300 ms.
 * Bei prefers-reduced-motion erscheint es sofort. Rein dekorativ: der Zustand
 * steht daneben als Text.
 */
export function AnimatedCheck({ checked, size = 28, animate = true }: AnimatedCheckProps) {
  const classes = ['hw-check', checked && 'hw-check--on', !animate && 'hw-check--static'].filter(Boolean).join(' ');
  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="14" cy="14" r="12.25" fill="var(--color-paper)" strokeWidth={1.5} />
      <path
        pathLength={1}
        d="M7.6 14.8 C9.6 17.4 11.2 19.4 12.4 20.6 C15.4 15.4 18.6 10.6 21 7.8"
      />
    </svg>
  );
}
