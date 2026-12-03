import { useId } from 'react';
import '../../../styles/weekbook.css';
import { CheckSymbol } from './symbols';
import { SMILEY_OPTIONS } from './smileys';
import type { SmileyValue } from './types';

export interface SmileyChoiceProps {
  /** Frage als Text. */
  question: string;
  /** Gewählter Smiley, null = noch nichts gewählt. */
  value: SmileyValue | null;
  onChange: (value: SmileyValue) => void;
  /** Hinweis unter der Frage. */
  hint?: string;
  /** Eigene Beschriftungen je Smiley (Standard: Eher nicht · Geht so · Ja). */
  options?: ReadonlyArray<{ value: SmileyValue; symbol: string; label: string }>;
}

/**
 * Drei große Smileys (😕 Eher nicht · 😐 Geht so · 😊 Ja). Die Auswahl steht als Rahmen
 * und Haken dar, nicht nur als Farbe. Jede Fläche ist mindestens 48 px hoch.
 */
export function SmileyChoice({ question, value, onChange, hint, options = SMILEY_OPTIONS }: SmileyChoiceProps) {
  const groupName = useId();
  return (
    <fieldset className="wbk-smiley">
      <legend className="wbk-smiley__question">{question}</legend>
      {hint ? <p className="wbk-smiley__hint">{hint}</p> : null}
      <div className="wbk-smiley__row">
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <label
              key={option.value}
              className={selected ? 'wbk-smiley__opt wbk-smiley__opt--selected' : 'wbk-smiley__opt'}
            >
              <input
                type="radio"
                name={groupName}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="wbk-sr-only"
              />
              <span className="wbk-smiley__face" aria-hidden="true">{option.symbol}</span>
              <span className="wbk-smiley__label">{option.label}</span>
              {selected ? <CheckSymbol size={18} /> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
