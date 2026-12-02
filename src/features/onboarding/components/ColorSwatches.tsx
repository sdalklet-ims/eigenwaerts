import { useId } from 'react';
import '../../../styles/onboarding.css';
import { OnbCheck } from './OnbCheck';

export interface ColorOption {
  /** CSS-Custom-Property aus tokens.css, z. B. '--color-sage'. */
  token: string;
  label: string;
}

/** Die sechs Pastell-Tokens aus tokens.css, mit deutschen Namen. */
export const PASTEL_COLOR_OPTIONS: ColorOption[] = [
  { token: '--color-sage', label: 'Salbeigrün' },
  { token: '--color-sky', label: 'Himmelblau' },
  { token: '--color-butter', label: 'Buttergelb' },
  { token: '--color-blossom', label: 'Kirschblüte' },
  { token: '--color-lilac', label: 'Flieder' },
  { token: '--color-apricot', label: 'Apricot' },
];

export interface ColorSwatchesProps {
  options: ColorOption[];
  value: string | null;
  onChange: (token: string) => void;
  /** Gruppenname für Screenreader. */
  groupLabel?: string;
  /** Gemeinsamer Radio-Name; fehlt er, wird einer erzeugt. */
  name?: string;
  /** Kleine Flächen ohne sichtbaren Namen, z. B. in einer Fachzeile. */
  compact?: boolean;
}

/** Farbflächen als Radiogruppe. Auswahl: Haken und dicker Rand, Name steht darunter. */
export function ColorSwatches({ options, value, onChange, groupLabel = 'Farbe wählen', name, compact = false }: ColorSwatchesProps) {
  const autoName = useId();
  const groupName = name ?? autoName;
  const groupClass = compact ? 'onb-swatches onb-swatches--compact' : 'onb-swatches';
  return (
    <div className={groupClass} role="radiogroup" aria-label={groupLabel}>
      {options.map((option) => (
        <label key={option.token} className={compact ? 'onb-swatch onb-swatch--compact' : 'onb-swatch'}>
          <input
            type="radio"
            className="onb-option__input"
            name={groupName}
            value={option.token}
            checked={value === option.token}
            onChange={() => onChange(option.token)}
          />
          <span className="onb-swatch__tile" style={{ background: `var(${option.token})` }}>
            <OnbCheck className="onb-option__mark" size={compact ? 24 : 32} />
          </span>
          <span className={compact ? 'onb-swatch__name visually-hidden' : 'onb-swatch__name'}>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
