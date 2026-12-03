// „Mein Wochenbuch“ (§19) im Tab „Ich“: Wochen neueste zuerst als Notizbuchseiten (keine
// Rangliste), eine Woche im Detail, der Wochenrückblick und „Meine Entwicklung“.
// Alles kommt aus IndexedDB (lokale Schnappschüsse) – das Wochenbuch braucht kein Netz.

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../../styles/weekbook.css';
import type { WeekId } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { Sheet } from '../../calendar/ui/Sheet';
import { WeekCard, WeekStateNotice } from '../components';
import {
  REVIEW_TEXTS,
  WEEKBOOK_TEXTS,
  WEEKBOOK_UI_TEXTS,
  WEEKLY_REFLECTION_PRESENT_TEXT,
  type MiniDay,
  type WeekbookSummary,
  type WeekbookWeek,
} from '../logic';
import { listWeekbook, loadWeekbookWeek } from '../services';
import { weekCardView } from '../state/view';
import { DevelopmentSection } from './DevelopmentSection';
import { WeekDetail } from './WeekDetail';
import { WeekReviewPanel } from './WeekReviewPanel';

type View = { type: 'list' } | { type: 'week'; weekId: WeekId } | { type: 'review'; weekId: WeekId };

export function WeekbookSheet({ onClose }: { onClose: () => void }) {
  const db = useDatabase();
  const [list, setList] = useState<WeekbookSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [days, setDays] = useState<ReadonlyMap<WeekId, MiniDay[]>>(new Map());
  const [weeks, setWeeks] = useState<ReadonlyMap<WeekId, WeekbookWeek | null>>(new Map());
  const [view, setView] = useState<View>({ type: 'list' });
  // Neu laden der Liste; `weekId` = diese Woche wurde gerade angesehen/geändert und wird frisch geladen.
  const [reload, setReload] = useState<{ n: number; weekId: WeekId | null }>({ n: 0, weekId: null });
  const topRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const weeksRef = useRef(weeks);
  weeksRef.current = weeks;

  const loadList = useCallback(
    async (refresh: WeekId | null) => {
      try {
        const summaries = await listWeekbook(db);
        setList(summaries);
        setFailed(false);
        // Miniaturen nach und nach (eine Woche nach der anderen), die Liste steht sofort.
        // Phase 8: schon geladene Wochen werden beim Zurückkehren nicht erneut gelesen –
        // nur die zuletzt geöffnete Woche (dort kann sich der Rückblick geändert haben).
        for (const s of summaries) {
          if (s.weekId !== refresh && weeksRef.current.get(s.weekId)) continue;
          const week = await loadWeekbookWeek(db, s.weekId);
          setWeeks((m) => new Map(m).set(s.weekId, week));
          if (week) setDays((m) => new Map(m).set(s.weekId, week.days));
        }
      } catch {
        setFailed(true);
      }
    },
    [db],
  );

  useEffect(() => {
    void loadList(reload.weekId);
  }, [loadList, reload]);

  const loadWeek = useCallback(
    async (weekId: WeekId) => {
      try {
        const week = await loadWeekbookWeek(db, weekId);
        setWeeks((m) => new Map(m).set(weekId, week));
      } catch {
        setWeeks((m) => new Map(m).set(weekId, null));
      }
    },
    [db],
  );

  const show = (next: View) => {
    setView(next);
    if (next.type === 'week' && !weeks.get(next.weekId)) void loadWeek(next.weekId);
  };

  // Beim Wechsel der Ansicht nach oben und die Überschrift in den Fokus (Screenreader, Tastatur).
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: 'start' });
    if (view.type !== 'list') headRef.current?.focus({ preventScroll: true });
  }, [view]);

  const summaryOf = (weekId: WeekId) => list?.find((s) => s.weekId === weekId) ?? weeks.get(weekId)?.summary ?? null;

  const back = (
    <button
      type="button"
      className="wbk-btn wbk-btn--quiet wbk-back"
      data-action="weekbook-back"
      onClick={() => {
        if (view.type === 'review') {
          void loadWeek(view.weekId);
          setView({ type: 'week', weekId: view.weekId });
        } else {
          setReload((r) => ({ n: r.n + 1, weekId: view.type === 'week' ? view.weekId : null }));
          setView({ type: 'list' });
        }
      }}
    >
      <span aria-hidden="true">←</span> {view.type === 'review' ? summaryOf(view.weekId)?.title || WEEKBOOK_UI_TEXTS.back : WEEKBOOK_UI_TEXTS.back}
    </button>
  );

  const content = () => {
    if (view.type === 'week') {
      const week = weeks.get(view.weekId);
      return (
        <>
          {back}
          <h3 className="wbk-detail__title" ref={headRef} tabIndex={-1}>
            {summaryOf(view.weekId)?.title}
          </h3>
          {week ? (
            <WeekDetail week={week} onOpenReview={() => setView({ type: 'review', weekId: view.weekId })} />
          ) : week === null ? (
            <WeekStateNotice variant="error" text={WEEKBOOK_UI_TEXTS.error} retryLabel={WEEKBOOK_UI_TEXTS.retry} onRetry={() => void loadWeek(view.weekId)} />
          ) : (
            <p className="wbk-quiet">{WEEKBOOK_UI_TEXTS.loading}</p>
          )}
        </>
      );
    }
    if (view.type === 'review') {
      return (
        <>
          {back}
          <h3 className="wbk-detail__title" ref={headRef} tabIndex={-1}>
            {REVIEW_TEXTS.title}
          </h3>
          <WeekReviewPanel weekId={view.weekId} />
        </>
      );
    }
    if (failed) {
      return <WeekStateNotice variant="error" text={WEEKBOOK_UI_TEXTS.error} retryLabel={WEEKBOOK_UI_TEXTS.retry} onRetry={() => setReload((r) => ({ n: r.n + 1, weekId: null }))} />;
    }
    if (!list) return <p className="wbk-quiet">{WEEKBOOK_UI_TEXTS.loading}</p>;
    return (
      <>
        {list.length === 0 ? (
          <div data-weekbook-empty="">
            <WeekStateNotice variant="empty" text={WEEKBOOK_TEXTS.empty} />
          </div>
        ) : (
          <div className="wbk-list" data-weekbook-list="">
            {list.map((s) => (
              <WeekCard
                key={s.weekId}
                week={weekCardView(s, days.get(s.weekId) ?? null)}
                openLabel={WEEKBOOK_UI_TEXTS.open}
                reflectionLabel={WEEKLY_REFLECTION_PRESENT_TEXT}
                onOpen={(id) => show({ type: 'week', weekId: id })}
              />
            ))}
          </div>
        )}
        <DevelopmentSection title={WEEKBOOK_UI_TEXTS.development} version={reload.n} />
      </>
    );
  };

  return (
    <Sheet name="wochenbuch" title={`📔 ${WEEKBOOK_TEXTS.title}`} onClose={onClose}>
      <div ref={topRef} className="wbk-sheet" data-weekbook="" data-view={view.type}>
        {content()}
      </div>
      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          {WEEKBOOK_UI_TEXTS.close}
        </button>
      </div>
    </Sheet>
  );
}
