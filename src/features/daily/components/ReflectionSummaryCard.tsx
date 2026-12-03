import { useId } from 'react';
import '../../../styles/daily.css';
import type { ReflectionSummaryItem } from './types';

export const SUMMARY_EMPTY_TEXT = 'Heute hast du nichts eingetragen. Das ist auch okay.';

export interface ReflectionSummaryCardProps {
  /** Überschrift, z. B. „Dein Rückblick“. */
  title?: string;
  /** Datum als Text, z. B. „Mittwoch, 2. Dezember“. */
  dateLabel?: string;
  items: ReflectionSummaryItem[];
  /** Öffnet die Antworten zum Ändern. */
  onEdit: () => void;
  editLabel?: string;
}

/** Eigene Antworten eines Tages als Label-Wert-Paare mit Symbol. Nur Anzeige, keine Bewertung. */
export function ReflectionSummaryCard({
  title = 'Dein Rückblick',
  dateLabel,
  items,
  onEdit,
  editLabel = 'Bearbeiten',
}: ReflectionSummaryCardProps) {
  const headingId = useId();

  return (
    <section className="daily-summary" aria-labelledby={headingId}>
      <header className="daily-summary__head">
        <h3 id={headingId} className="daily-summary__title">
          {title}
          {dateLabel ? <span className="daily-summary__date"> · {dateLabel}</span> : null}
        </h3>
        <button type="button" className="daily-summary__edit" onClick={onEdit}>
          {editLabel}
        </button>
      </header>

      {items.length === 0 ? (
        <p className="daily-summary__empty">{SUMMARY_EMPTY_TEXT}</p>
      ) : (
        <dl className="daily-summary__list">
          {items.map((item) => (
            <div key={item.id} className="daily-summary__pair">
              <dt className="daily-summary__label">
                {item.symbol ? <span aria-hidden="true">{item.symbol} </span> : null}
                {item.label}
              </dt>
              <dd className="daily-summary__value">{item.valueLabel}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
