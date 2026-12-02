import '../../../styles/onboarding.css';
import { OnbCheck } from './OnbCheck';

export type SmileyValue = 1 | 3 | 5;

export interface SmileyScaleProps {
  value: SmileyValue | null;
  onChange: (value: SmileyValue) => void;
  /** Beschriftungen für 😕, 😐, 😊 (in dieser Reihenfolge). */
  labels: [string, string, string];
  /** Gemeinsamer Name der Auswahlgruppe (eindeutig pro Seite). */
  name: string;
  /** Name der Gruppe für Screenreader. */
  groupLabel?: string;
  /** Kleinere Variante für Listen, z. B. Fächer. */
  compact?: boolean;
}

export const DEFAULT_RATING_LABELS: [string, string, string] = [
  'Mag ich nicht so gerne',
  'Finde ich ganz okay',
  'Mag ich sehr gerne',
];

const FACES: ReadonlyArray<{ value: SmileyValue; face: string }> = [
  { value: 1, face: '😕' },
  { value: 3, face: '😐' },
  { value: 5, face: '😊' },
];

/**
 * Drei große Selbsteinschätzungen als Radiogruppe. Ausgewählt: Haken, dicker Rand und Text,
 * nicht nur Farbe.
 */
export function SmileyScale({ value, onChange, labels, name, groupLabel = 'Deine Einschätzung', compact = false }: SmileyScaleProps) {
  const className = compact ? 'onb-smileys onb-smileys--compact' : 'onb-smileys';
  const optionClass = compact ? 'onb-option onb-smiley onb-smiley--compact' : 'onb-option onb-smiley';
  return (
    <div className={className} role="radiogroup" aria-label={groupLabel}>
      {FACES.map((option, index) => (
        <label key={option.value} className={optionClass}>
          <input
            type="radio"
            className="onb-option__input"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span className="onb-smiley__face" aria-hidden="true">
            {option.face}
          </span>
          <span className="onb-smiley__text">{labels[index]}</span>
          <OnbCheck className="onb-option__mark" />
        </label>
      ))}
    </div>
  );
}
