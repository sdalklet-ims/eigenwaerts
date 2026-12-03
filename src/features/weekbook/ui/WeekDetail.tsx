// Eine Wochenbuch-Seite (§19): Kalenderübersicht, Rückblick in Zahlen, ursprüngliche
// Aufgaben mit Paketen und Stand, Klassenarbeiten, Mitteilungen, Tages- und Wochenreflexion,
// Entdeckungen. Auch unvollständige Wochen werden vollständig gezeigt (offen bleibt sichtbar).

import { useMemo } from 'react';
import '../../../styles/weekbook.css';
import {
  BookSection,
  InsightList,
  MiniCalendar,
  ReflectionAnswers,
  TaskList,
  WeekStateNotice,
} from '../components';
import {
  INSIGHT_STATUS_LABELS,
  REVIEW_TEXTS,
  REVIEW_UI_TEXTS,
  WEEKBOOK_TEXTS,
  WEEKBOOK_UI_TEXTS,
  shortDayText,
  type WeekbookWeek,
} from '../logic';
import {
  assignmentTaskViews,
  dailyAnswerViews,
  examViews,
  insightViews,
  miniCalendarView,
  reviewView,
  weeklyAnswerViews,
} from '../state/view';
import { ReviewSummary } from './WeekReviewPanel';

export interface WeekDetailProps {
  week: WeekbookWeek;
  /** Öffnet den Wochenrückblick (Zahlen und Reflexion) dieser Woche. */
  onOpenReview: () => void;
}

export function WeekDetail({ week, onOpenReview }: WeekDetailProps) {
  const colors = useMemo(() => new Map(week.assignments.map((a) => [a.subjectName, a.colorVar])), [week.assignments]);
  const review = reviewView(week.review, (name) => colors.get(name));
  const calendar = miniCalendarView(week.days);
  const tasks = assignmentTaskViews(week.assignments);
  const exams = examViews(week.exams);
  const insights = insightViews(week.insights);
  const announcements = week.plan?.announcements ?? [];
  const empty =
    !week.review.hasData && calendar.blocks.length === 0 && tasks.length === 0 && exams.length === 0 && week.dailyReflections.length === 0 && !week.weeklyReflection;

  return (
    <div className="wbk-detail" data-week-detail={week.summary.weekId}>
      {week.summary.status === 'laufend' && <p className="wbk-card__note wbk-detail__running">{WEEKBOOK_TEXTS.running}</p>}
      {empty && <WeekStateNotice variant="empty" text={REVIEW_TEXTS.empty} />}

      {calendar.blocks.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.calendar}>
          <div className="wbk-detail__mini">
            <MiniCalendar view={calendar} />
          </div>
        </BookSection>
      )}

      {!empty && (
        <div className="wbk-detail__summary">
          <ReviewSummary view={review} status={week.review.status} title={WEEKBOOK_UI_TEXTS.numbers} />
        </div>
      )}

      {tasks.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.assignments}>
          <TaskList tasks={tasks} />
        </BookSection>
      )}

      {exams.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.exams}>
          <ul className="wbk-exams">
            {exams.map((e) => (
              <li key={e.id} className="wbk-exam" data-exam={e.id}>
                <p className="wbk-exam__title">
                  <span aria-hidden="true">📝</span> {e.title}
                </p>
                <p className="wbk-task__meta">
                  <span>{e.subject}</span>
                  <span>{e.when}</span>
                </p>
                {e.withdrawn && <p className="wbk-task__notes">{WEEKBOOK_UI_TEXTS.withdrawnNote}</p>}
                {e.topics.length > 0 && (
                  <p className="wbk-exam__topics">
                    {WEEKBOOK_UI_TEXTS.examTopics}: {e.topics.join(', ')}
                  </p>
                )}
                {e.packages.length > 0 && <TaskList tasks={e.packages} />}
                {e.hasReflection && (
                  <p className="wbk-exam__reflection">
                    <span aria-hidden="true">✎</span> {WEEKBOOK_UI_TEXTS.examReflection}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </BookSection>
      )}

      {announcements.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.plan}>
          <ul className="wbk-lines">
            {announcements.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </BookSection>
      )}

      {week.dailyReflections.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.dailyReflections}>
          {week.dailyReflections.map((r) => (
            <div key={r.id} className="wbk-day-reflection" data-day-reflection={r.date}>
              <h4 className="wbk-day-reflection__day">{shortDayText(r.date)}</h4>
              <ReflectionAnswers answers={dailyAnswerViews(r)} />
            </div>
          ))}
        </BookSection>
      )}

      <BookSection title={WEEKBOOK_TEXTS.weeklyReflection}>
        {week.weeklyReflection ? (
          <ReflectionAnswers answers={weeklyAnswerViews(week.weeklyReflection)} unansweredText={REVIEW_UI_TEXTS.notAnswered} />
        ) : week.summary.status !== 'kommend' ? (
          <p className="wbk-quiet">{WEEKBOOK_UI_TEXTS.reflectionMissing}</p>
        ) : null}
        <button type="button" className="wbk-btn" data-action="open-week-review" onClick={onOpenReview}>
          <span aria-hidden="true">📖</span> {WEEKBOOK_UI_TEXTS.openReview}
        </button>
      </BookSection>

      {insights.length > 0 && (
        <BookSection title={WEEKBOOK_TEXTS.insights}>
          <InsightList insights={insights} statusLabels={INSIGHT_STATUS_LABELS} />
        </BookSection>
      )}
    </div>
  );
}
