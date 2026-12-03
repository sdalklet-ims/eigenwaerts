import '../../../styles/daily.css';
import { useId } from 'react';
import { OpenItemCard } from './OpenItemCard';
import type { OpenItemLabels, OpenItemView } from './types';

export const OPEN_EMPTY_TEXT = 'Nichts offen. Alles im Blick.';

export interface OpenItemsPanelProps {
  items: OpenItemView[];
  onNewTime: (id: string) => void;
  onMoveToOtherDay: (id: string) => void;
  onReturnToUnplanned: (id: string) => void;
  /** Lernpakete für Klassenarbeiten (weder Pflicht noch freiwillig), eigener Abschnitt. */
  learningItems?: OpenItemView[];
  /** Texte von außen (Überschriften, Hinweis, Frage, Beschriftungen der Wege). */
  title?: string;
  optionalTitle?: string;
  optionalHint?: string;
  learningTitle?: string;
  question?: string;
  labels?: OpenItemLabels;
}

/** Bereich „Noch offene Aufgaben“. Pflicht zuerst, freiwillige Aufgaben getrennt und ruhiger. */
export function OpenItemsPanel({
  items,
  onNewTime,
  onMoveToOtherDay,
  onReturnToUnplanned,
  learningItems = [],
  title = 'Noch offene Aufgaben',
  optionalTitle = 'Freiwillig',
  optionalHint = 'Die kannst du machen, wenn du Lust hast.',
  learningTitle = 'Für Klassenarbeiten',
  question,
  labels,
}: OpenItemsPanelProps) {
  const headingId = useId();
  const learningId = useId();
  const required = items.filter((item) => item.required);
  const optional = items.filter((item) => !item.required);
  const handlers = { onNewTime, onMoveToOtherDay, onReturnToUnplanned, labels, question };

  return (
    <section className="daily-open-panel" aria-labelledby={headingId} data-open-panel="">
      <h2 id={headingId} className="daily-open-panel__title">{title}</h2>

      {items.length === 0 && learningItems.length === 0 ? (
        <p className="daily-open-panel__empty" role="status">{OPEN_EMPTY_TEXT}</p>
      ) : (
        <>
          {required.length > 0 ? (
            <div className="daily-open-panel__list">
              {required.map((item) => (
                <OpenItemCard key={item.id} item={item} {...handlers} />
              ))}
            </div>
          ) : null}

          {learningItems.length > 0 ? (
            <section className="daily-open-panel__optional" aria-labelledby={learningId}>
              <h3 id={learningId} className="daily-open-panel__subtitle">{learningTitle}</h3>
              <div className="daily-open-panel__list">
                {learningItems.map((item) => (
                  <OpenItemCard key={item.id} item={item} {...handlers} />
                ))}
              </div>
            </section>
          ) : null}

          {optional.length > 0 ? (
            <OptionalSection items={optional} title={optionalTitle} hint={optionalHint} handlers={handlers} />
          ) : null}
        </>
      )}
    </section>
  );
}

interface CardHandlers {
  onNewTime: (id: string) => void;
  onMoveToOtherDay: (id: string) => void;
  onReturnToUnplanned: (id: string) => void;
  labels?: OpenItemLabels;
  question?: string;
}

function OptionalSection({ items, title, hint, handlers }: { items: OpenItemView[]; title: string; hint: string; handlers: CardHandlers }) {
  const headingId = useId();
  return (
    <section className="daily-open-panel__optional" aria-labelledby={headingId}>
      <h3 id={headingId} className="daily-open-panel__subtitle">{title}</h3>
      <p className="daily-open-panel__hint">{hint}</p>
      <div className="daily-open-panel__list">
        {items.map((item) => (
          <OpenItemCard key={item.id} item={item} quiet {...handlers} />
        ))}
      </div>
    </section>
  );
}
