import '../../../styles/daily.css';
import { useId } from 'react';
import { OpenItemCard } from './OpenItemCard';
import type { OpenItemView } from './types';

export const OPEN_EMPTY_TEXT = 'Nichts offen. Alles im Blick.';

export interface OpenItemsPanelProps {
  items: OpenItemView[];
  onNewTime: (id: string) => void;
  onMoveToOtherDay: (id: string) => void;
  onReturnToUnplanned: (id: string) => void;
}

/** Bereich „Noch offene Aufgaben“. Pflicht zuerst, freiwillige Aufgaben getrennt und ruhiger. */
export function OpenItemsPanel({ items, onNewTime, onMoveToOtherDay, onReturnToUnplanned }: OpenItemsPanelProps) {
  const headingId = useId();
  const required = items.filter((item) => item.required);
  const optional = items.filter((item) => !item.required);

  return (
    <section className="daily-open-panel" aria-labelledby={headingId}>
      <h2 id={headingId} className="daily-open-panel__title">Noch offene Aufgaben</h2>

      {items.length === 0 ? (
        <p className="daily-open-panel__empty" role="status">{OPEN_EMPTY_TEXT}</p>
      ) : (
        <>
          {required.length > 0 ? (
            <div className="daily-open-panel__list">
              {required.map((item) => (
                <OpenItemCard
                  key={item.id}
                  item={item}
                  onNewTime={onNewTime}
                  onMoveToOtherDay={onMoveToOtherDay}
                  onReturnToUnplanned={onReturnToUnplanned}
                />
              ))}
            </div>
          ) : null}

          {optional.length > 0 ? <OptionalSection items={optional} onNewTime={onNewTime} onMoveToOtherDay={onMoveToOtherDay} onReturnToUnplanned={onReturnToUnplanned} /> : null}
        </>
      )}
    </section>
  );
}

function OptionalSection({ items, onNewTime, onMoveToOtherDay, onReturnToUnplanned }: OpenItemsPanelProps) {
  const headingId = useId();
  return (
    <section className="daily-open-panel__optional" aria-labelledby={headingId}>
      <h3 id={headingId} className="daily-open-panel__subtitle">Freiwillig</h3>
      <p className="daily-open-panel__hint">Die kannst du machen, wenn du Lust hast.</p>
      <div className="daily-open-panel__list">
        {items.map((item) => (
          <OpenItemCard
            key={item.id}
            item={item}
            quiet
            onNewTime={onNewTime}
            onMoveToOtherDay={onMoveToOtherDay}
            onReturnToUnplanned={onReturnToUnplanned}
          />
        ))}
      </div>
    </section>
  );
}
