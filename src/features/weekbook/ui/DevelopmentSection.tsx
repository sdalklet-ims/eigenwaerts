// „Meine Entwicklung“ (§21): frühere und heutige eigene Einschätzung nebeneinander, je
// Gruppe. Keine Scores, keine Richtung, keine Wertung. Nur lokale Daten.

import { useEffect, useState } from 'react';
import '../../../styles/weekbook.css';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { ProgressComparison } from '../components';
import { DEVELOPMENT_TEXTS, type DevelopmentView } from '../logic';
import { loadDevelopmentView } from '../services';
import { developmentGroupViews } from '../state/view';

export interface DevelopmentSectionProps {
  /** Überschrift; ohne Überschrift nur der Inhalt. */
  title?: string;
  /** Neu laden, wenn sich dieser Wert ändert. */
  version?: number;
  /** Auch zeigen, wenn es noch gar keine Antworten gibt. */
  showWithoutData?: boolean;
}

export function DevelopmentSection({ title, version = 0, showWithoutData = false }: DevelopmentSectionProps) {
  const db = useDatabase();
  const [view, setView] = useState<DevelopmentView | null>(null);

  useEffect(() => {
    let alive = true;
    loadDevelopmentView(db)
      .then((v) => alive && setView(v))
      .catch(() => alive && setView(null));
    return () => {
      alive = false;
    };
  }, [db, version]);

  if (!view) return null;
  if (view.groups.length === 0 && !showWithoutData) return null;
  const groups = developmentGroupViews(view);

  return (
    <section className="wbk-dev" data-development="" aria-label={title ?? DEVELOPMENT_TEXTS.title}>
      {title && <h3 className="wbk-dev__title">{title}</h3>}
      <p className="wbk-dev__subtitle">{DEVELOPMENT_TEXTS.title}</p>
      {groups.length === 0 ? (
        <p className="wbk-quiet" data-development-empty="">
          {DEVELOPMENT_TEXTS.empty}
        </p>
      ) : (
        <>
          <p className="wbk-quiet">{DEVELOPMENT_TEXTS.intro}</p>
          {groups.map((g) => (
            <ProgressComparison
              key={g.id}
              title={g.title}
              dimensions={g.dimensions}
              earlierLabel={DEVELOPMENT_TEXTS.earlier}
              nowLabel={DEVELOPMENT_TEXTS.now}
              unansweredText={DEVELOPMENT_TEXTS.notAnswered}
              emptyText={DEVELOPMENT_TEXTS.empty}
            />
          ))}
        </>
      )}
    </section>
  );
}
