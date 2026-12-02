// „Lernprofil“: Verlauf der eigenen Antworten zu „Wie ich lerne“ mit Datum.
// „Fragen noch einmal beantworten“ legt einen neuen Schnappschuss an (nur beantwortete Fragen,
// nichts wird ueberschrieben). Die Gegenueberstellung frueher/jetzt ist neutral: keine Wertung,
// keine Richtung, keine Aussage ueber Faehigkeiten. Die Antworten steuern nichts.

import { useCallback, useEffect, useState } from 'react';
import type { LearningProfileSnapshot, Rating, SelfAssessment, SelfAssessmentDimension, Subject } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { localIsoDate } from '../../calendar/state/controller';
import { Sheet } from '../../calendar/ui/Sheet';
import { SmileyScale } from '../../onboarding/components';
import { ONBOARDING_SNAPSHOT_ID } from '../../onboarding/logic';
import { smileyValue } from '../../onboarding/OnboardingFlow';
import {
  LEARNING_QUESTIONS,
  ONBOARDING_LEARNING_DIMENSIONS,
  SUBJECT_RATING_LABELS,
  compareAssessments,
  learningAnswerOptions,
  ratingToSmiley,
} from '../logic';
import { addSnapshot, listSnapshots, listSubjects } from '../services';
import { formatLongDate } from './format';

export const LEARNING_TEXTS = {
  intro: 'Hier stehen deine Antworten zu „Wie ich lerne“ – mit dem Tag, an dem du sie gegeben hast.',
  empty: 'Noch gibt es hier keine Antworten. Wenn du magst, kannst du die Fragen jetzt beantworten.',
  again: 'Fragen noch einmal beantworten',
  askIntro: 'Hier gibt es kein Richtig und kein Falsch. Du kannst jede Frage auslassen. Deine früheren Antworten bleiben gespeichert.',
  compareTitle: 'Damals und jetzt',
  compareHint:
    'Das zeigt nur, was du selbst gesagt hast. Wie man sich selbst einschätzt, kann sich ändern – das ist ganz normal. Es sagt nichts darüber, was du kannst.',
  same: 'Gleiche Antwort wie damals',
  different: 'Andere Antwort als damals',
  notAnswered: 'nicht beantwortet',
} as const;

function answerText(dimension: SelfAssessmentDimension, value: Rating | null): string {
  const s = ratingToSmiley(value);
  if (!s) return LEARNING_TEXTS.notAnswered;
  return `${s.emoji} ${LEARNING_QUESTIONS[dimension].answers[s.id]}`;
}

function snapshotLabel(s: LearningProfileSnapshot): string {
  return s.id === ONBOARDING_SNAPSHOT_ID ? `${formatLongDate(s.date)} · beim Kennenlernen` : formatLongDate(s.date);
}

function SnapshotCard({ snapshot, subjects }: { snapshot: LearningProfileSnapshot; subjects: readonly Subject[] }) {
  return (
    <article className="me-card" data-snapshot={snapshot.id}>
      <h4 className="me-card__title">
        <span aria-hidden="true">🗓️</span> {snapshotLabel(snapshot)}
      </h4>
      <dl className="me-answers">
        {snapshot.assessments.map((a) => (
          <div key={a.dimension} className="me-answers__row">
            <dt>{LEARNING_QUESTIONS[a.dimension].question}</dt>
            <dd>{answerText(a.dimension, a.value)}</dd>
          </div>
        ))}
        {snapshot.subjectAssessments.map((a) => {
          const s = ratingToSmiley(a.value);
          return (
            <div key={a.subjectId} className="me-answers__row">
              <dt>{subjects.find((x) => x.id === a.subjectId)?.name ?? 'Fach'}</dt>
              <dd>{s ? `${s.emoji} ${SUBJECT_RATING_LABELS[s.id]}` : LEARNING_TEXTS.notAnswered}</dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}

function Comparison({ earlier, later }: { earlier: LearningProfileSnapshot; later: LearningProfileSnapshot }) {
  const rows = compareAssessments(earlier, later);
  if (rows.length === 0) return null;
  return (
    <section className="me-compare" data-compare="">
      <h3 className="onb-subhead">{LEARNING_TEXTS.compareTitle}</h3>
      <p className="sheet__text">{LEARNING_TEXTS.compareHint}</p>
      <ul className="me-compare__list">
        {rows.map((r) => (
          <li key={r.dimension} className="me-compare__row" data-dimension={r.dimension}>
            <p className="me-compare__question">{r.frage}</p>
            <div className="me-compare__cols">
              <p>
                <span className="me-compare__when">Damals ({formatLongDate(earlier.date)})</span>
                <span>{answerText(r.dimension, r.vorher)}</span>
              </p>
              <p>
                <span className="me-compare__when">Jetzt ({formatLongDate(later.date)})</span>
                <span>{answerText(r.dimension, r.nachher)}</span>
              </p>
            </div>
            {r.vorher !== null && r.nachher !== null && (
              <p className="me-compare__note">{r.geaendert ? LEARNING_TEXTS.different : LEARNING_TEXTS.same}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LearningSheet({ onClose }: { onClose: () => void }) {
  const db = useDatabase();
  const [snapshots, setSnapshots] = useState<LearningProfileSnapshot[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [asking, setAsking] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<SelfAssessmentDimension, Rating>>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, subs] = await Promise.all([listSnapshots(db), listSubjects(db, { includeArchived: true })]);
    setSnapshots(list);
    setSubjects(subs);
  }, [db]);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const list: SelfAssessment[] = Object.entries(answers).map(([dimension, value]) => ({
      dimension: dimension as SelfAssessmentDimension,
      value: value as Rating,
    }));
    const r = await addSnapshot(db, localIsoDate(), list);
    if (!r.ok) {
      setMessage(r.message);
      return;
    }
    setMessage(null);
    setAnswers({});
    setAsking(false);
    await load();
  };

  const [latest, previous] = snapshots ?? [];

  return (
    <Sheet name="lernprofil" title="🌱 Lernprofil" onClose={onClose}>
      {asking ? (
        <>
          <p className="sheet__text">{LEARNING_TEXTS.askIntro}</p>
          {ONBOARDING_LEARNING_DIMENSIONS.map((dimension) => (
            <section key={dimension} className="onb-question" data-question={dimension}>
              <h3 className="onb-subhead">{LEARNING_QUESTIONS[dimension].question}</h3>
              <SmileyScale
                compact
                name={`wieder-${dimension}`}
                value={smileyValue(answers[dimension])}
                onChange={(value) => setAnswers((a) => ({ ...a, [dimension]: value }))}
                labels={learningAnswerOptions(dimension).map((o) => o.label) as [string, string, string]}
                groupLabel={LEARNING_QUESTIONS[dimension].question}
              />
            </section>
          ))}
          {message && (
            <p className="sheet__message sheet__message--shown" role="status">
              {message}
            </p>
          )}
          <div className="sheet__actions">
            <button type="button" className="btn" data-action="cancel" onClick={() => setAsking(false)}>
              Abbrechen
            </button>
            <button type="button" className="btn btn--primary" data-action="save" onClick={() => void save()}>
              Speichern
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="sheet__text">{snapshots && snapshots.length === 0 ? LEARNING_TEXTS.empty : LEARNING_TEXTS.intro}</p>
          <button type="button" className="btn btn--primary me-wide" data-action="ask-again" onClick={() => setAsking(true)}>
            <span aria-hidden="true">✏️</span> {LEARNING_TEXTS.again}
          </button>
          {latest && previous && <Comparison earlier={previous} later={latest} />}
          {snapshots && snapshots.length > 0 && (
            <section className="me-history" data-history="">
              <h3 className="onb-subhead">Alle Antworten</h3>
              {snapshots.map((s) => (
                <SnapshotCard key={s.id} snapshot={s} subjects={subjects} />
              ))}
            </section>
          )}
          <div className="sheet__actions">
            <span />
            <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
              Fertig
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
