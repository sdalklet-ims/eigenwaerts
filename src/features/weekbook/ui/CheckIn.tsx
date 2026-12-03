// Langfristige Entwicklung (§21): dezente Einladung, einzelne Fragen vom Anfang noch einmal
// zu beantworten. „Später“ fragt frühestens nach 14 Tagen wieder. Bei „Ja“ dieselben
// Smiley-Fragen wie beim Kennenlernen; gespeichert wird ein neuer Schnappschuss (nur
// beantwortete Fragen, ohne Antwort nichts). Danach früher/heute nebeneinander, ohne Wertung.

import { useCallback, useEffect, useState } from 'react';
import '../../../styles/onboarding.css';
import '../../../styles/weekbook.css';
import type { Rating, SelfAssessment, SubjectAssessment } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { Sheet } from '../../calendar/ui/Sheet';
import { SmileyScale } from '../../onboarding/components';
import { smileyValue } from '../../onboarding/OnboardingFlow';
import { ReassessInvite } from '../components';
import { DEVELOPMENT_TEXTS, DEVELOPMENT_UI_TEXTS, WEEKBOOK_UI_TEXTS, type CheckInQuestion } from '../logic';
import { getLearningCheckIn, postponeLearningCheckIn, saveLearningCheckIn, type LearningCheckIn } from '../services';
import { DevelopmentSection } from './DevelopmentSection';

/** Ist die Wiederholung fällig? Liest nur; reload nach „Später“ oder nach dem Speichern. */
export function useLearningCheckIn(): { checkIn: LearningCheckIn | null; reload: () => void } {
  const db = useDatabase();
  const [checkIn, setCheckIn] = useState<LearningCheckIn | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    getLearningCheckIn(db)
      .then((c) => alive && setCheckIn(c))
      .catch(() => alive && setCheckIn(null));
    return () => {
      alive = false;
    };
  }, [db, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { checkIn, reload };
}

/** Einladung im Tab „Ich“ (nur wenn fällig). */
export function CheckInInvite({ onAccept, onLater }: { onAccept: () => void; onLater: () => void }) {
  return (
    <ReassessInvite
      question={DEVELOPMENT_TEXTS.checkInOffer}
      hint={DEVELOPMENT_TEXTS.checkInHint}
      acceptLabel={DEVELOPMENT_TEXTS.accept}
      laterLabel={DEVELOPMENT_TEXTS.later}
      onAccept={onAccept}
      onLater={onLater}
    />
  );
}

export function usePostponeCheckIn(): () => Promise<void> {
  const db = useDatabase();
  return useCallback(async () => {
    await postponeLearningCheckIn(db);
  }, [db]);
}

const labelsOf = (q: CheckInQuestion) => q.options.map((o) => o.label) as [string, string, string];

export function CheckInSheet({ questions, onClose }: { questions: readonly CheckInQuestion[]; onClose: () => void }) {
  const db = useDatabase();
  const [answers, setAnswers] = useState<Record<string, Rating>>({});
  const [result, setResult] = useState<'saved' | 'nothing' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    const assessments: SelfAssessment[] = [];
    const subjectAssessments: SubjectAssessment[] = [];
    for (const q of questions) {
      const value = answers[q.key];
      if (value === undefined) continue;
      if (q.kind === 'lernen') assessments.push({ dimension: q.dimension, value });
      else subjectAssessments.push({ subjectId: q.subjectId, value });
    }
    const r = await saveLearningCheckIn(db, { assessments, subjectAssessments });
    if (!r.ok) {
      setMessage(r.message);
      return;
    }
    setMessage(null);
    setResult(r.saved ? 'saved' : 'nothing');
  };

  return (
    <Sheet name="entwicklung" title={`🌱 ${DEVELOPMENT_UI_TEXTS.sheetTitle}`} onClose={onClose}>
      <div className="wbk-sheet" data-checkin="" data-result={result ?? 'open'}>
        {result ? (
          <>
            <p className="wbk-notice" role="status" data-checkin-result={result}>
              {result === 'saved' ? DEVELOPMENT_TEXTS.done : DEVELOPMENT_TEXTS.nothingSaved}
            </p>
            <DevelopmentSection title={WEEKBOOK_UI_TEXTS.development} showWithoutData />
          </>
        ) : (
          <>
            <p className="sheet__text">{DEVELOPMENT_TEXTS.checkInHint}</p>
            {questions.map((q) => (
              <section key={q.key} className="onb-question" data-checkin-question={q.key}>
                <h3 className="onb-subhead">{q.kind === 'fach' ? `${q.subjectName}: ${q.question}` : q.question}</h3>
                <SmileyScale
                  compact
                  name={`checkin-${q.key}`}
                  value={smileyValue(answers[q.key])}
                  onChange={(value) => setAnswers((a) => ({ ...a, [q.key]: value }))}
                  labels={labelsOf(q)}
                  groupLabel={q.kind === 'fach' ? q.subjectName : q.question}
                />
              </section>
            ))}
            {message && (
              <p className="sheet__message sheet__message--shown" role="status">
                {message}
              </p>
            )}
          </>
        )}
      </div>
      <div className="sheet__actions">
        {result ? (
          <>
            <span />
            <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
              {DEVELOPMENT_UI_TEXTS.close}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" data-action="cancel" onClick={onClose}>
              {DEVELOPMENT_UI_TEXTS.cancel}
            </button>
            <button type="button" className="btn btn--primary" data-action="save" onClick={() => void save()}>
              {DEVELOPMENT_UI_TEXTS.save}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
