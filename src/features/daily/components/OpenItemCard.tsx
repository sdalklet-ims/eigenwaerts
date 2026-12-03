import '../../../styles/daily.css';
import { subjectStyle } from '../../homework/components/subjectColor';
import type { OpenItemView } from './types';

export const OPEN_ITEM_QUESTION = 'Diese Aufgabe ist noch offen. Wann möchtest du sie machen?';

export interface OpenItemCardProps {
  item: OpenItemView;
  onNewTime: (id: string) => void;
  onMoveToOtherDay: (id: string) => void;
  onReturnToUnplanned: (id: string) => void;
  /** Freiwillige Aufgaben stehen ruhiger da. */
  quiet?: boolean;
}

/** Eine offene Aufgabe mit drei großen Wegen. Sachlich, ohne Warnfarbe. */
export function OpenItemCard({ item, onNewTime, onMoveToOtherDay, onReturnToUnplanned, quiet = false }: OpenItemCardProps) {
  const headingId = `open-item-${item.id}`;
  return (
    <article
      className={quiet ? 'daily-open daily-open--quiet' : 'daily-open'}
      style={subjectStyle(item.subjectColorVar)}
      aria-labelledby={headingId}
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

      <p className="daily-open__question">{OPEN_ITEM_QUESTION}</p>

      <div className="daily-open__actions">
        <button type="button" className="daily-open__btn" onClick={() => onNewTime(item.id)}>
          <span aria-hidden="true">🕒</span> Neuer Zeitpunkt
        </button>
        <button type="button" className="daily-open__btn" onClick={() => onMoveToOtherDay(item.id)}>
          <span aria-hidden="true">📅</span> Auf einen anderen Tag
        </button>
        <button type="button" className="daily-open__btn" onClick={() => onReturnToUnplanned(item.id)}>
          <span aria-hidden="true">↩</span> Zurück zu Noch einzuplanen
        </button>
      </div>
    </article>
  );
}
