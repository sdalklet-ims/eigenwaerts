// Lernpakete anlegen – immer vom Kind selbst, nie automatisch.
// Fall A (Themen bekannt): Das Kind waehlt Themen aus, je Thema entsteht ein Paket; oder es
//   legt ein eigenes, frei benanntes Paket an.
// Fall B (Themen unbekannt): „Was möchtest du für diese Arbeit üben?“ und freie Eingabe;
//   eigene Themen werden dabei als Themen der Arbeit ergaenzt (lokal).
// Rueckgriff: Beim ersten Paket fuer eine Arbeit erscheinen vorsichtige Hinweise aus den
//   eigenen frueheren Reflexionen (recallForNewExam). Keine Daten → nichts.

import { useEffect, useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/exams.css';
import type { Exam } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { Sheet } from '../../calendar/ui/Sheet';
import { ChoiceChips } from '../../onboarding/components/ChoiceChips';
import { subjectStyle } from '../../homework/components/subjectColor';
import { AddPackageForm, type AddPackageFormValue } from '../components/AddPackageForm';
import { RecallNotice } from '../components/RecallNotice';
import { PACKAGE_IDEA_EXAMPLES, PROMPT_KNOWN_TOPICS, PROMPT_UNKNOWN_TOPICS, effectiveTopics, matchTopic, type RecallHint } from '../logic';
import { recallForNewExam } from '../services';
import type { ExamActions } from '../state/actions';

export interface AddPackageSheetProps {
  db: EigenwaertsDatabase;
  exam: Exam;
  colorVar: string;
  /** Hat die Arbeit schon Lernpakete? Nur beim ersten gibt es den Rueckgriff. */
  hasPackages: boolean;
  actions: ExamActions;
  /** Einleitung, z. B. nach dem Angebot „noch eine Lerneinheit“. */
  intro?: string;
  onDone: (message: string) => void;
  onClose: () => void;
}

export function AddPackageSheet({ db, exam, colorVar, hasPackages, actions, intro, onDone, onClose }: AddPackageSheetProps) {
  const topics = effectiveTopics(exam);
  const known = topics.length > 0;
  const [picked, setPicked] = useState<string[]>([]);
  const [hints, setHints] = useState<RecallHint[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasPackages) return;
    let alive = true;
    recallForNewExam(db, { excludeExamId: exam.id }).then(
      (h) => alive && setHints(h),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [db, exam.id, hasPackages]);

  const dropHint = (kind: RecallHint['kind'], answer: 'ja' | 'nein') => {
    setHints((list) => list.filter((h) => h.kind !== kind));
    if (answer === 'ja') setMessage('Schön! Du entscheidest selbst, wie du es machst.');
  };

  const fromTopics = async () => {
    if (busy || picked.length === 0) return;
    setBusy(true);
    try {
      const r = await actions.createFromTopics(exam.id, picked);
      if (!r.ok) setMessage(r.message);
      else onDone(r.packages.length === 1 ? 'Ein Lernpaket ist angelegt.' : `${r.packages.length} Lernpakete sind angelegt.`);
    } finally {
      setBusy(false);
    }
  };

  const freePackage = async (value: AddPackageFormValue) => {
    if (busy) return;
    setBusy(true);
    try {
      const own = value.topics.filter((t) => !matchTopic(exam, t));
      if (own.length > 0) {
        const added = await actions.addTopics(exam.id, own);
        if (!added.ok) {
          setMessage(added.message);
          return;
        }
      }
      const r = await actions.createPackage(exam.id, {
        title: value.title,
        topics: value.topics,
        ...(value.plannedMinutes !== null ? { plannedMinutes: value.plannedMinutes } : {}),
      });
      if (!r.ok) setMessage(r.message);
      else onDone(`„${r.pkg.title}“ ist angelegt.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      name="exam-add"
      onClose={onClose}
      title={
        <span className="pkg-sheet__title" style={subjectStyle(colorVar)}>
          <span className="pkg-sheet__swatch" aria-hidden="true" />
          Lernpaket für „{exam.title}“
        </span>
      }
    >
      {intro && <p className="sheet__intro">{intro}</p>}
      {hints.map((h) => (
        <div key={h.kind} data-recall={h.kind}>
          <RecallNotice text={h.text} onYes={() => dropHint(h.kind, 'ja')} onNo={() => dropHint(h.kind, 'nein')} />
        </div>
      ))}

      {known ? (
        <section className="exam-topics-pick" aria-label="Aus Themen anlegen" data-topics-pick="">
          <p className="exam-topics-pick__prompt">{PROMPT_KNOWN_TOPICS}</p>
          <ChoiceChips
            legend="Themen dieser Arbeit"
            options={topics.map((t) => ({ id: t, label: t, symbol: '•' }))}
            selected={picked}
            onToggle={(id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))}
          />
          <p className="exam-topics-pick__hint">Für jedes Thema, das du auswählst, entsteht ein eigenes Lernpaket.</p>
          <div className="exam-actions">
            <button type="button" className="onb-btn onb-btn--primary" data-action="from-topics" disabled={busy || picked.length === 0} onClick={() => void fromTopics()}>
              {picked.length <= 1 ? 'Lernpaket anlegen' : `${picked.length} Lernpakete anlegen`}
            </button>
          </div>
          <p className="exam-topics-pick__or">Oder ein eigenes Lernpaket:</p>
        </section>
      ) : null}

      {/* Fall B: AddPackageForm fragt selbst „Was möchtest du für diese Arbeit üben?“ */}
      <div data-free-package="" {...(known ? {} : { 'data-unknown-topics': PROMPT_UNKNOWN_TOPICS })}>
        <AddPackageForm
          topics={topics}
          topicsKnown={known}
          placeholder={`z. B. ${PACKAGE_IDEA_EXAMPLES[0]}`}
          onSubmit={(v) => void freePackage(v)}
        />
      </div>

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        <button type="button" className="btn" data-action="close" onClick={onClose}>
          Schließen
        </button>
      </div>
    </Sheet>
  );
}
