import '../../../styles/daily.css';
import { subjectStyle } from '../../homework/components/subjectColor';
import type { OpenItemLabels, OpenItemView } from './types';

export const OPEN_ITEM_QUESTION = 'Diese Aufgabe ist noch offen. Wann möchtest du sie machen?';

export const DEFAULT_OPEN_ITEM_LABELS: OpenItemLabels = {
  newTime: 'Neuer Zeitpunkt',
  otherDay: 'Auf einen anderen Tag',
  back: 'Zurück zu Noch einzuplanen',
};

export interface OpenItemCardProps {
  item: OpenItemView;
  onNewTime: (id: string) => void;
  onMoveToOtherDay: (id: string) => void;
  onReturnToUnplanned: (id: string) => void;
  /** Freiwillige Aufgaben stehen ruhiger da. */
  quiet?: boolean;
  /** Eigene Beschriftungen der drei Wege. */
  labels?: OpenItemLabels;
  /** Eigene Frage unter der Karte. */
  question?: string;
}

/** Eine offene Aufgabe mit drei großen Wegen. Sachlich, ohne Warnfarbe. */
export function OpenItemCard({
  item,
  onNewTime,
  onMoveToOtherDay,
  onReturnToUnplanned,
  quiet = false,
  labels = DEFAULT_OPEN_ITEM_LABELS,
  question = OPEN_ITEM_QUESTION,
}: OpenItemCardProps) {
  const headingId = `open-item-${item.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const canReturn = item.canReturnToUnplanned !== false;
  return (
    <article
      className={quiet ? 'daily-open daily-open--quiet' : 'daily-open'}
      style={subjectStyle(item.subjectColorVar)}
      aria-labelledby={headingId}
      data-open-item={item.id}
    >
      <div className="daily-open__head">
        <p className="daily-open__subject">
          {item.subject}
          {item.pagesLabel ? <span className="daily-open__pages"> · {item.pagesLabel}</span> : null}
        </p>
        <p id={headingId} className="daily-open__title">{item.title}</p>
        {item.required ? (
          <p className="daily-open__kind">
            <span aria-hidden="true">!</span> Pflicht
          </p>
        ) : null}
        {item.whenLabel ? <p className="daily-open__when">{item.whenLabel}</p> : null}
        {item.deadlineNote ? (
          <p className="daily-open__deadline">
            <span aria-hidden="true">🗓</span> {item.deadlineNote}
          </p>
        ) : null}
      </div>

      <p className="daily-open__question">{question}</p>

      <div className="daily-open__actions">
        <button type="button" className="daily-open__btn" data-open-action="new-time" onClick={() => onNewTime(item.id)}>
          <span aria-hidden="true">🕒</span> {labels.newTime}
        </button>
        <button type="button" className="daily-open__btn" data-open-action="other-day" onClick={() => onMoveToOtherDay(item.id)}>
          <span aria-hidden="true">📅</span> {labels.otherDay}
        </button>
        {canReturn ? (
          <button type="button" className="daily-open__btn" data-open-action="back" onClick={() => onReturnToUnplanned(item.id)}>
            <span aria-hidden="true">↩</span> {labels.back}
          </button>
        ) : null}
      </div>
    </article>
  );
}
