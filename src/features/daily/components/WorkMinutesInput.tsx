import type { ChangeEvent } from 'react';
import '../../../styles/daily.css';
import '../../../styles/onboarding.css';
import type { WorkMinutesValue } from './types';

const MIN_MINUTES = 0;
const MAX_MINUTES = 999;

export const WORK_MINUTES_QUESTION = 'Wie lange hast du gearbeitet?';
export const WORK_MINUTES_HINT = 'Das ist nur für dich. Eine Stoppuhr brauchst du nicht.';

export interface WorkMinutesInputProps {
  /** Minuten, „unknown“ für „Weiß ich nicht“, null = noch nicht beantwortet. */
  value: WorkMinutesValue;
  onChange: (value: WorkMinutesValue) => void;
  /** Frage als Text; Standard „Wie lange hast du gearbeitet?“. */
  question?: string;
  /** Hinweis unter der Frage; Standard erklärt, dass es nur für das Kind ist. */
  hint?: string;
}

const clamp = (minutes: number): number => Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, minutes));

/**
 * Freiwillige Eingabe der Arbeitszeit: Schritte von 5 und 15 Minuten, Zahl direkt tippbar,
 * „Weiß ich nicht“ als eigener Knopf. Kein Timer, keine Wertung.
 */
export function WorkMinutesInput({
  value,
  onChange,
  question = WORK_MINUTES_QUESTION,
  hint = WORK_MINUTES_HINT,
}: WorkMinutesInputProps) {
  const current = typeof value === 'number' ? value : 0;
  const unknown = value === 'unknown';

  const step = (delta: number) => onChange(clamp(current + delta));

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value.trim();
    if (raw === '') {
      onChange(null);
      return;
    }
    const parsed = Math.round(Number(raw));
    if (Number.isFinite(parsed)) onChange(clamp(parsed));
  };

  return (
    <fieldset className="daily-work">
      <legend className="daily-work__question">
        {question} <span className="daily-work__optional">(freiwillig)</span>
      </legend>
      <p className="daily-work__hint">{hint}</p>

      <div className="daily-work__row">
        <button type="button" className="daily-work__step" aria-label="−15 Minuten" onClick={() => step(-15)}>
          −15
        </button>
        <button type="button" className="daily-work__step" aria-label="−5 Minuten" onClick={() => step(-5)}>
          −5
        </button>

        <div className="daily-work__value">
          <input
            type="number"
            inputMode="numeric"
            className="daily-work__input"
            aria-label="Minuten"
            min={MIN_MINUTES}
            max={MAX_MINUTES}
            step={1}
            placeholder="–"
            value={typeof value === 'number' ? value : ''}
            onChange={handleInput}
          />
          <span className="daily-work__unit" aria-hidden="true">Min</span>
        </div>

        <button type="button" className="daily-work__step" aria-label="+5 Minuten" onClick={() => step(5)}>
          +5
        </button>
        <button type="button" className="daily-work__step" aria-label="+15 Minuten" onClick={() => step(15)}>
          +15
        </button>
      </div>

      <button
        type="button"
        className="daily-work__unknown"
        aria-pressed={unknown}
        onClick={() => onChange(unknown ? null : 'unknown')}
      >
        <span aria-hidden="true">{unknown ? '✓ ' : '❔ '}</span>
        Weiß ich nicht
      </button>
    </fieldset>
  );
}
