import type { ReactNode } from 'react';
import '../../../styles/daily.css';

export interface DayHeaderProps {
  /** Wochentag und Datum, groß, z. B. „Mittwoch, 2. Dezember“. */
  dateLabel: string;
  /** Zeigt „Heute“ als Text an, wenn der angezeigte Tag heute ist. */
  isToday: boolean;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
  /** Optionale Begrüßungszeile, z. B. „Hallo Mia.“ (Text kommt von außen). */
  greeting?: ReactNode;
}

/** Kopf der Tagesansicht: Datum groß, Tagwechsel mit großen Knöpfen. */
export function DayHeader({ dateLabel, isToday, onPrevious, onToday, onNext, greeting }: DayHeaderProps) {
  return (
    <header className="daily-head">
      {greeting ? <p className="daily-head__greeting">{greeting}</p> : null}
      <div className="daily-head__top">
        <h2 className="daily-head__date">
          {dateLabel}
          {isToday ? (
            <span className="daily-head__today">
              <span aria-hidden="true">●</span> Heute
            </span>
          ) : null}
        </h2>
      </div>
      <nav className="daily-head__nav" aria-label="Tag wechseln">
        <button type="button" className="daily-head__btn" onClick={onPrevious}>
          <span aria-hidden="true">←</span> Gestern
        </button>
        <button
          type="button"
          className="daily-head__btn daily-head__btn--today"
          aria-current={isToday ? 'date' : undefined}
          onClick={onToday}
        >
          Heute
        </button>
        <button type="button" className="daily-head__btn" onClick={onNext}>
          Morgen <span aria-hidden="true">→</span>
        </button>
      </nav>
    </header>
  );
}
