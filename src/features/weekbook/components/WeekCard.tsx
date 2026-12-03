import { useId } from 'react';
import '../../../styles/weekbook.css';
import { MiniCalendar } from './MiniCalendar';
import type { WeekCardView } from './types';

export interface WeekCardProps {
  week: WeekCardView;
  /** Öffnet die Woche im Detail. Fehlt er, gibt es keinen Öffnen-Knopf. */
  onOpen?: (weekId: string) => void;
  /** Beschriftung des Öffnen-Knopfs. */
  openLabel?: string;
  /** Beschriftung des Zeichens „Rückblick vorhanden“. */
  reflectionLabel?: string;
}

/**
 * Eine Wochenbuch-Seite in der Liste: Notizbuchseite mit Klebeband-Ecke, Titel,
 * Wochenminiatur, 1–2 Zahlenzeilen und das Zeichen „Rückblick vorhanden“.
 * Keine Ränge, keine Auszeichnung.
 */
export function WeekCard({ week, onOpen, openLabel = 'Seite öffnen', reflectionLabel = 'Rückblick vorhanden' }: WeekCardProps) {
  const headingId = useId();
  const lines = week.lines.slice(0, 2);

  return (
    <article className="wbk-card" aria-labelledby={headingId} data-week={week.id}>
      <header className="wbk-card__head">
        <h3 id={headingId} className="wbk-card__title">{week.title}</h3>
        {week.note ? <p className="wbk-card__note">{week.note}</p> : null}
        {week.hasReflection ? (
          <p className="wbk-card__badge">
            <span aria-hidden="true">✎</span> {reflectionLabel}
          </p>
        ) : null}
      </header>

      <MiniCalendar view={week.calendar} />

      {lines.length > 0 ? (
        <ul className="wbk-card__lines">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      ) : null}

      {onOpen ? (
        <button type="button" className="wbk-btn wbk-card__open" data-open-week={week.id} onClick={() => onOpen(week.id)}>
          {openLabel}
        </button>
      ) : null}
    </article>
  );
}
