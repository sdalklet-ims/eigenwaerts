import '../../../styles/homework.css';

export interface ScissorIconProps {
  size?: number;
  className?: string;
}

/**
 * Handgezeichnete Schere (Inline-SVG), rein dekorativ. Die Klingen sind eine
 * eigene Gruppe, damit die Schnitt-Bewegung sie um den Drehpunkt dreht.
 */
export function ScissorIcon({ size = 32, className }: ScissorIconProps) {
  return (
    <svg
      className={className ? `hw-scissor ${className}` : 'hw-scissor'}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <g
        className="hw-scissor__blades"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10.6 21.4 Q18.8 13.4 25.8 4.4" />
        <path d="M21.4 21.6 Q13.2 13.2 6.2 4.6" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <ellipse cx="9" cy="25.2" rx="3.6" ry="3.2" transform="rotate(-25 9 25.2)" />
        <ellipse cx="23" cy="25.2" rx="3.6" ry="3.2" transform="rotate(25 23 25.2)" />
      </g>
    </svg>
  );
}
