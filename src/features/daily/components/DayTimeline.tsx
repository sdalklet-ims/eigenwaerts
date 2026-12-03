import type { CSSProperties } from 'react';
import '../../../styles/daily.css';
import { EmptyState } from '../../homework/components/StatusNotices';
import { StatusMark } from '../../homework/components/StatusMark';
import { subjectStyle } from '../../homework/components/subjectColor';
import { ExamDayHint } from '../../exams/components/ExamDayHint';
import { TaskCheckRow } from './TaskCheckRow';
import type { DayItemKind, DayItemView } from './types';

export const DAY_EMPTY_TEXT = 'Heute ist nichts geplant. Das ist auch okay.';
export const WEEKEND_EMPTY_TEXT = 'Wochenende. Heute ist nichts geplant. Das ist auch okay.';

const KIND_LABEL: Readonly<Record<DayItemKind, string>> = {
  schule: 'Schule',
  hort: 'Hort',
  fest: 'Termin',
  aufgabe: 'Aufgabe',
  lernen: 'Lernen',
  persoenlich: 'Persönlich',
  freizeit: 'Freizeit',
  pruefung: 'Prüfung',
};

/** Gleiches Wort (ohne Groß-/Kleinschreibung und Leerzeichen am Rand)? */
export function isSameLabel(a: string | null | undefined, b: string): boolean {
  return (a ?? '').trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');
}

/** Standardsymbol je Art, wenn kein eigenes Symbol gesetzt ist. Rein dekorativ. */
const KIND_SYMBOL: Readonly<Record<DayItemKind, string>> = {
  schule: '🏫',
  hort: '🏠',
  fest: '📌',
  aufgabe: '📝',
  lernen: '📖',
  persoenlich: '💬',
  freizeit: '🌿',
  pruefung: '✏️',
};

const STATUS_TEXT = { offen: 'offen', angefangen: 'angefangen', geschafft: 'geschafft' } as const;

/** Frühester Beginn in Minuten ab Mitternacht; null ohne Uhrzeit. */
function startMinutes(timeLabel: string | null): number | null {
  if (!timeLabel) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(timeLabel);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Nach Zeit sortiert; Einträge ohne Uhrzeit stehen am Ende, in ihrer Reihenfolge. */
export function sortByTime(items: readonly DayItemView[]): DayItemView[] {
  return items
    .map((item, index) => ({ item, index, start: startMinutes(item.timeLabel) }))
    .sort((a, b) => {
      if (a.start === null && b.start === null) return a.index - b.index;
      if (a.start === null) return 1;
      if (b.start === null) return -1;
      return a.start - b.start || a.index - b.index;
    })
    .map((entry) => entry.item);
}

export interface DayTimelineProps {
  items: DayItemView[];
  /** Am Wochenende leicht abgewandelter leerer Zustand. */
  weekend?: boolean;
  /** Eigener Text für den leeren Tag. */
  emptyText?: string;
  /** Fehlt der Wert, sind Aufgaben nur zur Ansicht (ohne Abhaken). */
  onToggleDone?: (id: string) => void;
  onEditItem?: (id: string) => void;
  onMoveItem?: (id: string) => void;
}

/** Tagesliste ohne Zeitraster: Karten nach Uhrzeit, Hort mit eingerückten Aufgaben. */
export function DayTimeline({ items, weekend = false, emptyText, onToggleDone, onEditItem, onMoveItem }: DayTimelineProps) {
  if (items.length === 0) {
    return <EmptyState text={emptyText ?? (weekend ? WEEKEND_EMPTY_TEXT : DAY_EMPTY_TEXT)} />;
  }

  const handlers: ItemHandlers = { onToggleDone, onEditItem, onMoveItem };

  return (
    <ol className="daily-timeline">
      {sortByTime(items).map((item) => (
        <li key={item.id} className="daily-timeline__row" data-day-item={item.id} data-kind={item.kind}>
          <span className="daily-timeline__time">
            {item.timeLabel ?? (item.kind === 'pruefung' ? '' : 'ohne Uhrzeit')}
          </span>
          <DayItemCard item={item} handlers={handlers} />
        </li>
      ))}
    </ol>
  );
}

interface ItemHandlers {
  onToggleDone?: (id: string) => void;
  onEditItem?: (id: string) => void;
  onMoveItem?: (id: string) => void;
}

function DayItemCard({ item, handlers, nested = false }: { item: DayItemView; handlers: ItemHandlers; nested?: boolean }) {
  const { kind } = item;

  // Klassenarbeit ohne Uhrzeit: nur ein Tageshinweis. Mit Uhrzeit: Karte mit dem Beginn (keine Dauer).
  if (kind === 'pruefung' && !item.timeLabel) {
    return <ExamDayHint title={item.title} subjectColorVar={item.subjectColorVar} />;
  }

  if (kind === 'hort') {
    // Heißt der Hort-Eintrag selbst „Hort“, steht das Wort nur einmal da (Phase 8).
    const ownTitle = isSameLabel(item.title, KIND_LABEL.hort) ? null : item.title;
    return (
      <section className="daily-hort" aria-label={ownTitle ? `${KIND_LABEL.hort}: ${ownTitle}` : KIND_LABEL.hort}>
        <header className="daily-hort__head">
          <span className="daily-kind" aria-hidden="true">
            <span>{item.symbol ?? KIND_SYMBOL.hort}</span>
          </span>
          <span className="daily-hort__title">
            <span className="daily-hort__label">{KIND_LABEL.hort}</span>
            {ownTitle}
          </span>
        </header>
        {item.nested && item.nested.length > 0 ? (
          <ul className="daily-hort__list">
            {item.nested.map((child) => (
              <li key={child.id} data-day-item={child.id} data-kind={child.kind}>
                <DayItemCard item={child} handlers={handlers} nested />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    );
  }

  // Aufgabe oder Lernpaket mit Abhaken: eigene Zeile in Fachfarbe
  if ((kind === 'aufgabe' || kind === 'lernen') && item.status && handlers.onToggleDone) {
    const id = item.id;
    return (
      <TaskCheckRow
        title={item.title}
        subject={item.subject}
        subjectColorVar={item.subjectColorVar}
        plannedMinutes={item.plannedMinutes}
        status={item.status}
        required={item.required}
        onToggleDone={() => handlers.onToggleDone?.(id)}
        onEdit={handlers.onEditItem ? () => handlers.onEditItem?.(id) : undefined}
        onMove={handlers.onMoveItem ? () => handlers.onMoveItem?.(id) : undefined}
      />
    );
  }

  const isTask = kind === 'aufgabe' || kind === 'lernen';
  const style: CSSProperties | undefined = isTask ? subjectStyle(item.subjectColorVar) : undefined;
  const symbol = item.symbol ?? KIND_SYMBOL[kind];
  const duration =
    item.plannedMinutes === undefined || item.plannedMinutes === null ? null : `${item.plannedMinutes} Min`;

  return (
    <article
      className={`daily-item daily-item--${kind}${nested ? ' daily-item--nested' : ''}`}
      style={style}
      aria-label={`${KIND_LABEL[kind]}: ${item.title}${item.timeLabel ? `, ${item.timeLabel}` : ''}`}
    >
      <span className="daily-kind" aria-hidden="true">
        <span>{symbol}</span>
      </span>
      <div className="daily-item__body">
        <p className="daily-item__kind">{KIND_LABEL[kind]}</p>
        <p className="daily-item__title">{item.title}</p>
        {item.locationLabel || duration || item.status || item.required !== undefined ? (
          <p className="daily-item__meta">
            {item.locationLabel ? <span>{item.locationLabel}</span> : null}
            {duration ? <span>{duration}</span> : null}
            {item.required === undefined ? null : (
              <span>
                <span aria-hidden="true">{item.required ? '!' : '+'}</span>{' '}
                {item.required ? 'Pflicht' : 'freiwillig'}
              </span>
            )}
            {item.status ? (
              <span className="daily-item__status">
                <StatusMark status={item.status} size={18} />
                {STATUS_TEXT[item.status]}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </article>
  );
}
