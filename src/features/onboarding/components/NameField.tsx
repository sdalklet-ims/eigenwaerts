import { useId } from 'react';
import '../../../styles/onboarding.css';

export interface NameFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  hint?: string;
  maxLength?: number;
}

/** Großes Textfeld für den Vornamen. Bewusst ohne autoFocus, damit die iPad-Tastatur nicht sofort aufklappt. */
export function NameField({
  value,
  onChange,
  label = 'Wie heißt du?',
  hint = 'Dein Vorname oder ein Spitzname reicht.',
  maxLength = 30,
}: NameFieldProps) {
  const inputId = useId();
  const hintId = useId();
  return (
    <div className="onb-field">
      <label htmlFor={inputId} className="onb-field__label">
        {label}
      </label>
      <input
        id={inputId}
        className="onb-input onb-input--large"
        type="text"
        value={value}
        maxLength={maxLength}
        autoCapitalize="words"
        autoComplete="given-name"
        enterKeyHint="next"
        aria-describedby={hintId}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={hintId} className="onb-field__hint">
        {hint}
      </p>
    </div>
  );
}
