import { useId } from 'react';
import '../../../styles/onboarding.css';
import { OnbCheck } from './OnbCheck';

export interface NumberChoiceProps {
  min: number;
  max: number;
  value: number | null;
  onChange: (value: number) => void;
  /** Frage als sichtbare Überschrift, z. B. „Wie alt bist du?“. */
  label: string;
  /** Einheit neben den Zahlen, z. B. „Klasse“ oder „Jahre“. */
  suffix?: string;
}

/** Große Zahlenauswahl als Button-Reihe, z. B. Alter oder Klasse. */
export function NumberChoice({ min, max, value, onChange, label, suffix }: NumberChoiceProps) {
  const groupName = useId();
  const numbers: number[] = [];
  for (let n = min; n <= max; n += 1) numbers.push(n);

  return (
    <fieldset className="onb-number">
      <legend className="onb-number__label">{label}</legend>
      <div className="onb-number__row">
        {numbers.map((n) => (
          <label key={n} className="onb-option onb-number__option">
            <input
              type="radio"
              className="onb-option__input"
              name={groupName}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
            />
            <span aria-hidden="true">{n}</span>
            {suffix ? <span className="visually-hidden"> {suffix}</span> : null}
            <OnbCheck className="onb-option__mark" size={22} />
          </label>
        ))}
        {suffix ? <span className="onb-number__suffix" aria-hidden="true">{suffix}</span> : null}
      </div>
    </fieldset>
  );
}
