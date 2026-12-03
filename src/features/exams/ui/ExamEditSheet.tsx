// Klassenarbeit von Hand eintragen, aendern, loeschen – oder bei importierten Arbeiten nur
// fehlende Angaben ergaenzen (Uhrzeit, solange der Plan keine nennt; weitere Themen).
// Der Import-Inhalt bleibt dabei unveraendert (setExamLocalAdditions schreibt nur Exam.local).

import { useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/exams.css';
import type { Exam, TimeOfDay } from '../../../types';
import { Sheet, type ChoiceSpec } from '../../calendar/ui/Sheet';
import { ExamEditSheetContent } from '../components/ExamEditSheetContent';
import type { ExamEditValues } from '../components/types';
import { EXAM_FIELD_MESSAGES, effectiveTopics, normalizeTopics, type ExamFieldError, type LocalAdditionsPatch } from '../logic';
import type { ExamActions } from '../state/actions';

export interface ExamEditSheetProps {
  /** null = neue Klassenarbeit. */
  exam: Exam | null;
  actions: ExamActions;
  ask: (spec: ChoiceSpec) => Promise<string>;
  onDone: (message: string, examId: string | null) => void;
  onClose: () => void;
}

function initialValues(exam: Exam | null): ExamEditValues {
  if (!exam) return { date: '', time: null, title: '', subject: '', topics: [] };
  if (exam.source === 'import') {
    return { date: exam.date, time: exam.time ?? exam.local?.time ?? null, title: exam.title, subject: exam.subject, topics: effectiveTopics(exam) };
  }
  return { date: exam.date, time: exam.time, title: exam.title, subject: exam.subject, topics: [...exam.topics] };
}

const cleanTime = (t: string | null): TimeOfDay | null => (t && t.trim() !== '' ? t : null);

export function ExamEditSheet({ exam, actions, ask, onDone, onClose }: ExamEditSheetProps) {
  const [values, setValues] = useState<ExamEditValues>(() => initialValues(exam));
  const [errors, setErrors] = useState<ExamFieldError[]>([]);
  const [busy, setBusy] = useState(false);
  const imported = exam?.source === 'import';

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!exam) {
        const r = await actions.createExam({
          subject: values.subject,
          date: values.date,
          time: cleanTime(values.time),
          title: values.title,
          topics: values.topics,
        });
        if (r.ok) onDone(r.message ?? 'Die Klassenarbeit ist eingetragen.', r.exam.id);
        else setErrors(r.errors);
        return;
      }
      if (imported) {
        const patch: LocalAdditionsPatch = {};
        const time = cleanTime(values.time);
        if (exam.time) {
          if (time !== exam.time) {
            setErrors([{ field: 'time', message: EXAM_FIELD_MESSAGES.timeFromPlan }]);
            return;
          }
        } else if (time !== (exam.local?.time ?? null)) patch.time = time;
        const planKeys = new Set(exam.topics.map((t) => t.trim().toLocaleLowerCase('de')));
        const own = normalizeTopics(values.topics).filter((t) => !planKeys.has(t.toLocaleLowerCase('de')));
        if (JSON.stringify(own) !== JSON.stringify(exam.local?.topics ?? [])) patch.topics = own;
        if (Object.keys(patch).length === 0) {
          onDone('Es gab nichts Neues zu speichern.', exam.id);
          return;
        }
        const r = await actions.setLocal(exam.id, patch);
        if (r.ok) onDone('Deine Ergänzungen sind gespeichert. Der Wochenplan bleibt unverändert.', exam.id);
        else setErrors(r.errors);
        return;
      }
      const r = await actions.editExam(exam.id, {
        subject: values.subject,
        date: values.date,
        time: cleanTime(values.time),
        title: values.title,
        topics: values.topics,
      });
      if (r.ok) onDone('Deine Änderungen sind gespeichert.', exam.id);
      else setErrors(r.errors);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!exam || imported || busy) return;
    const first = await ask({
      title: `Möchtest du die Klassenarbeit „${exam.title}“ löschen?`,
      choices: [
        { value: 'yes', label: 'Ja, löschen' },
        { value: 'no', label: 'Nein, behalten', primary: true },
      ],
      dismissValue: 'no',
    });
    if (first !== 'yes') return;
    let r = await actions.deleteExam(exam.id);
    if (!r.ok && r.needsConfirmation) {
      const second = await ask({
        title: r.message,
        choices: [
          { value: 'yes', label: 'Ja, alles löschen' },
          { value: 'no', label: 'Nein, behalten', primary: true },
        ],
        dismissValue: 'no',
      });
      if (second !== 'yes') return;
      r = await actions.deleteExam(exam.id, true);
    }
    if (r.ok) onDone(`„${exam.title}“ ist gelöscht.`, null);
    else setErrors([{ field: 'exam', message: r.message }]);
  };

  const title = !exam ? '✏️ Neue Klassenarbeit' : imported ? `Angaben ergänzen: ${exam.title}` : `Klassenarbeit ändern: ${exam.title}`;

  return (
    <Sheet name="exam-edit" onClose={onClose} title={title}>
      <ExamEditSheetContent values={values} onChange={setValues} imported={imported} planTopics={imported ? exam?.topics : undefined} />
      {imported && exam?.time ? <p className="exam-field__hint">Die Uhrzeit steht im Wochenplan und bleibt so.</p> : null}
      {errors.length > 0 && (
        <ul className="exam-errors" role="alert" data-errors="">
          {errors.map((e, i) => (
            <li key={`${e.field}-${i}`}>💬 {e.message}</li>
          ))}
        </ul>
      )}
      <div className="sheet__actions">
        {exam && !imported && (
          <button type="button" className="btn btn--quiet" data-action="delete-exam" onClick={() => void remove()}>
            🗑 Löschen
          </button>
        )}
        <button type="button" className="btn" data-action="cancel" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="btn btn--primary" data-action="save" disabled={busy} onClick={() => void save()}>
          ✓ Speichern
        </button>
      </div>
    </Sheet>
  );
}
