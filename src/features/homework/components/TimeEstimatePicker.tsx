import { useId, useState } from 'react';
import '../../../styles/homework.css';

const MAIN_MINUTES = [15, 30, 45, 60] as const;
const MORE_MINUTES = [75, 90, 120, 150, 180] as const;

export interface TimeEstimatePickerProps {
  /** Aktuelle Schätzung in Minuten, null = noch keine. */
  value: number | null;
  onChange: (minutes: number) => void;
}

/** Planungshilfe: Wie lange brauchst du vermutlich? Keine Leistungsvorgabe. */
export function TimeEstimatePicker({ value, onChange }: TimeEstimatePickerProps) {
  const questionId = useId();
  const moreId = useId();
  const [showMore, setShowMore] = useState<boolean>(
    () => value !== null && (MORE_MINUTES as readonly number[]).includes(value),
  );

  const chip = (minutes: number) => {
    const selected = value === minutes;
    return (
      <button
        key={minutes}
        type="button"
        role="radio"
        aria-checked={selected}
        className={selected ? 'hw-time__chip hw-time__chip--selected' : 'hw-time__chip'}
        onClick={() => onChange(minutes)}
      >
        {selected ? <span aria-hidden="true">✓</span> : null}
        {minutes} Min
      </button>
    );
  };

  return (
    <div className="hw-time">
      <p id={questionId} className="hw-time__question">
        Wie lange brauchst du vermutlich?
      </p>
      <div role="radiogroup" aria-labelledby={questionId} className="hw-time__options">
        {MAIN_MINUTES.map(chip)}
      </div>
      <button
        type="button"
        className="hw-time__more"
        aria-expanded={showMore}
        aria-controls={moreId}
        onClick={() => setShowMore((open) => !open)}
      >
        mehr…
      </button>
      {showMore ? (
        <div id={moreId} role="radiogroup" aria-labelledby={questionId} className="hw-time__options">
          {MORE_MINUTES.map(chip)}
        </div>
      ) : null}
      <p className="hw-time__hint">Das ist nur eine Schätzung.</p>
    </div>
  );
}
