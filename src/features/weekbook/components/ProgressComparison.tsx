import { useId } from 'react';
import '../../../styles/weekbook.css';
import { smileyOption } from './smileys';
import type { ProgressDimensionView, ProgressRating } from './types';

export const PROGRESS_EMPTY_TEXT = 'Noch keine Einschätzung. Das ist okay.';
export const PROGRESS_CHANGED_TEXT = 'Deine Einschätzung hat sich verändert.';
export const PROGRESS_SAME_TEXT = 'gleich geblieben';

export interface ProgressComparisonProps {
  dimensions: ProgressDimensionView[];
  /** Überschrift, Standard „Früher und heute“. */
  title?: string;
  /** Beschriftung der ersten Spalte, Standard „Am Anfang“. */
  earlierLabel?: string;
  /** Beschriftung der zweiten Spalte, Standard „Heute“. */
  nowLabel?: string;
  /** Text ohne Einträge. */
  emptyText?: string;
  /** Text für eine fehlende Antwort. */
  unansweredText?: string;
}

function ratingText(rating: ProgressRating): string {
  return 'smiley' in rating ? `${smileyOption(rating.smiley).label}` : rating.text;
}

function ratingSymbol(rating: ProgressRating): string | null {
  return 'smiley' in rating ? smileyOption(rating.smiley).symbol : null;
}

function sameRating(a: ProgressRating, b: ProgressRating): boolean {
  if ('smiley' in a && 'smiley' in b) return a.smiley === b.smiley;
  if ('text' in a && 'text' in b) return a.text === b.text;
  return false;
}

function RatingCell({ rating, label, unanswered }: { rating: ProgressRating | null; label: string; unanswered: string }) {
  return (
    <div className="wbk-cmp__cell">
      <dt className="wbk-cmp__when">{label}</dt>
      <dd className="wbk-cmp__value">
        {rating ? (
          <>
            {ratingSymbol(rating) ? <span className="wbk-cmp__face" aria-hidden="true">{ratingSymbol(rating)}</span> : null}
            <span>{ratingText(rating)}</span>
          </>
        ) : (
          <span className="wbk-cmp__open">{unanswered}</span>
        )}
      </dd>
    </div>
  );
}

interface RowLabels {
  earlier: string;
  now: string;
  unanswered: string;
}

function DimensionRow({ dimension, labels }: { dimension: ProgressDimensionView; labels: RowLabels }) {
  const titleId = useId();
  const { start, now } = dimension;
  // Nur wenn beide Werte da sind, gibt es einen Zusatz. Ohne Farbe, ohne Pfeil, ohne Wertung.
  const note =
    start && now ? (dimension.note ?? (sameRating(start, now) ? PROGRESS_SAME_TEXT : PROGRESS_CHANGED_TEXT)) : null;

  return (
    <section className="wbk-cmp__dim" aria-labelledby={titleId} data-dimension={dimension.id}>
      <h3 id={titleId} className="wbk-cmp__label">{dimension.label}</h3>
      <dl className="wbk-cmp__pair">
        <RatingCell rating={start} label={labels.earlier} unanswered={labels.unanswered} />
        <RatingCell rating={now} label={labels.now} unanswered={labels.unanswered} />
      </dl>
      {note ? <p className="wbk-cmp__note">{note}</p> : null}
    </section>
  );
}

/** Früher und heute je Dimension, nebeneinander und ohne Pfeil oder Wertung. */
export function ProgressComparison({
  dimensions,
  title = 'Früher und heute',
  earlierLabel = 'Am Anfang',
  nowLabel = 'Heute',
  emptyText = PROGRESS_EMPTY_TEXT,
  unansweredText = 'Nicht beantwortet',
}: ProgressComparisonProps) {
  const headingId = useId();
  const labels: RowLabels = { earlier: earlierLabel, now: nowLabel, unanswered: unansweredText };
  return (
    <section className="wbk-cmp" aria-labelledby={headingId}>
      <h2 id={headingId} className="wbk-cmp__title">{title}</h2>
      {dimensions.length === 0 ? (
        <p className="wbk-empty__text">{emptyText}</p>
      ) : (
        dimensions.map((dimension) => <DimensionRow key={dimension.id} dimension={dimension} labels={labels} />)
      )}
    </section>
  );
}
