// Wochenrückblick einer Woche (§18): sachliche Zahlen (WeekSummary, Zeiten und Lernorte
// getrennt) und die freiwillige Wochenreflexion. Liest und schreibt nur lokal (IndexedDB).

import { useCallback, useEffect, useState } from 'react';
import '../../../styles/weekbook.css';
import type { Subject, WeekId, WeeklyReflection } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { findSubject, subjectColorVar } from '../../homework/logic';
import { BookSection, ReflectionAnswers, WeekStateNotice, WeekSummary } from '../components';
import {
  REVIEW_TEXTS,
  REVIEW_UI_TEXTS,
  WEEKBOOK_UI_TEXTS,
  WEEKLY_REFLECTION_TEXTS,
  hasAnyWeeklyAnswer,
  type WeekReview,
} from '../logic';
import { getWeeklyReflection, loadWeekReview } from '../services';
import { reviewView, weeklyAnswerViews, type ReviewView } from '../state/view';
import { WeekReflectionFlow } from './WeekReflectionFlow';

interface Loaded {
  review: WeekReview;
  reflection: WeeklyReflection | null;
  subjects: Subject[];
}

/** Zeiten und Lernorte: geplant und angegeben stehen immer getrennt, ohne Wertung. */
export function ReviewExtras({ view }: { view: ReviewView }) {
  return (
    <>
      {view.timeLines.length > 0 && (
        <BookSection title={REVIEW_TEXTS.time}>
          <ul className="wbk-lines" data-review-time="">
            {view.timeLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {view.timeNote && <p className="wbk-quiet">{view.timeNote}</p>}
        </BookSection>
      )}
      {(view.plannedLocationLines.length > 0 || view.reportedLocationLines.length > 0) && (
        <BookSection title={REVIEW_TEXTS.locations}>
          {view.plannedLocationLines.length > 0 && (
            <>
              <p className="wbk-sublabel">{REVIEW_TEXTS.plannedLocations}</p>
              <ul className="wbk-lines">
                {view.plannedLocationLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          {view.reportedLocationLines.length > 0 && (
            <>
              <p className="wbk-sublabel">{REVIEW_TEXTS.reportedLocations}</p>
              <ul className="wbk-lines">
                {view.reportedLocationLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </BookSection>
      )}
    </>
  );
}

export function ReviewSummary({ view, status, title = REVIEW_TEXTS.title }: { view: ReviewView; status: WeekReview['status']; title?: string }) {
  return (
    <>
      <WeekSummary
        summary={view.summary}
        title={title}
        lines={view.lines}
        headings={{ subjects: REVIEW_TEXTS.bySubject, days: REVIEW_TEXTS.byDay }}
        daysNote={REVIEW_TEXTS.packageNote}
        emptyText={REVIEW_TEXTS.empty}
      />
      {status === 'laufend' && <p className="wbk-quiet">{REVIEW_TEXTS.running}</p>}
      <ReviewExtras view={view} />
    </>
  );
}

export interface WeekReviewPanelProps {
  weekId: WeekId;
  /** Nach jeder gespeicherten Antwort (z. B. um Ideen oder das Wochenbuch neu zu laden). */
  onChanged?: () => void;
  /** Direkt mit der Reflexion beginnen. */
  startWithReflection?: boolean;
}

export function WeekReviewPanel({ weekId, onChanged, startWithReflection = false }: WeekReviewPanelProps) {
  const db = useDatabase();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [flow, setFlow] = useState<{ startAt: number } | null>(startWithReflection ? { startAt: 0 } : null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [review, reflection, subjects] = await Promise.all([loadWeekReview(db, weekId), getWeeklyReflection(db, weekId), db.getAll('subjects')]);
      if (!review) throw new Error('Woche ungültig');
      setData({ review, reflection, subjects });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [db, weekId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed) return <WeekStateNotice variant="error" text={WEEKBOOK_UI_TEXTS.error} retryLabel={WEEKBOOK_UI_TEXTS.retry} onRetry={() => void load()} />;
  if (!data) return <p className="wbk-quiet" data-week-review-loading="">{WEEKBOOK_UI_TEXTS.loading}</p>;

  const { review, reflection, subjects } = data;
  const view = reviewView(review, (name) => {
    const s = findSubject(subjects, name);
    return s ? subjectColorVar(s.color) : undefined;
  });
  const answered = reflection !== null && hasAnyWeeklyAnswer(reflection);

  if (flow) {
    return (
      <div className="wbk-panel" data-week-review={weekId} data-mode="reflection">
        <WeekReflectionFlow
          weekId={weekId}
          reflection={reflection}
          startAt={flow.startAt}
          onSaved={(r) => {
            setData((d) => (d ? { ...d, reflection: r } : d));
            onChanged?.();
          }}
          onClose={({ finished }) => {
            setFlow(null);
            if (finished) setNotice(answered ? WEEKLY_REFLECTION_TEXTS.done : WEEKLY_REFLECTION_TEXTS.allSkipped);
            void load();
          }}
        />
      </div>
    );
  }

  return (
    <div className="wbk-panel" data-week-review={weekId} data-mode="summary">
      <ReviewSummary view={view} status={review.status} title={WEEKBOOK_UI_TEXTS.numbers} />
      <BookSection title={REVIEW_UI_TEXTS.reflectionTitle}>
        {notice && (
          <p className="wbk-notice" role="status" data-review-notice="">
            {notice}
          </p>
        )}
        {answered ? (
          <>
            <ReflectionAnswers answers={weeklyAnswerViews(reflection)} unansweredText={REVIEW_UI_TEXTS.notAnswered} />
            <button type="button" className="wbk-btn" data-action="weekly-reflection-edit" onClick={() => setFlow({ startAt: 0 })}>
              <span aria-hidden="true">✏️</span> {WEEKLY_REFLECTION_TEXTS.edit}
            </button>
          </>
        ) : review.status === 'kommend' ? (
          <p className="wbk-quiet">{REVIEW_UI_TEXTS.future}</p>
        ) : (
          <>
            <p className="wbk-quiet">{WEEKLY_REFLECTION_TEXTS.intro}</p>
            <button type="button" className="wbk-btn wbk-btn--primary" data-action="weekly-reflection-start" onClick={() => setFlow({ startAt: 0 })}>
              <span aria-hidden="true">📖</span> {WEEKLY_REFLECTION_TEXTS.manual}
            </button>
          </>
        )}
      </BookSection>
    </div>
  );
}
