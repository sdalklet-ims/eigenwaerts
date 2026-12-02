// Pruefungsreflexionen in IndexedDB und Rueckgriff bei der naechsten Vorbereitung.

import type { ExamReflection, Id } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services';
import { hasAnyAnswer, mergeExamReflection, recallHints, type ExamReflectionPatch, type RecallHint, type RecallOptions, type ReflectionFieldError } from '../logic';

export async function getExamReflection(db: EigenwaertsDatabase, examId: Id): Promise<ExamReflection | undefined> {
  const list = await db.getAllFromIndex('examReflections', 'byExam', examId);
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/** Alle Reflexionen, neueste Arbeit zuerst. */
export async function listExamReflections(db: EigenwaertsDatabase): Promise<ExamReflection[]> {
  const [reflections, exams] = await Promise.all([db.getAll('examReflections'), db.getAll('exams')]);
  const dateOf = new Map(exams.map((e) => [e.id, e.date]));
  return reflections.sort((a, b) => (dateOf.get(b.examId) ?? b.date).localeCompare(dateOf.get(a.examId) ?? a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

export type SaveReflectionResult =
  | { ok: true; saved: boolean; reflection: ExamReflection | null }
  | { ok: false; errors: ReflectionFieldError[]; message: string };

/**
 * Reflexion anlegen bzw. ergaenzen (ein Datensatz je Arbeit, idempotent). Moeglich ab dem
 * Tag der Arbeit, unabhaengig vom Stand der Lernpakete. Alles ueberspringbar: ohne jede
 * Antwort wird nichts neu angelegt (saved: false).
 */
export async function saveExamReflection(
  db: EigenwaertsDatabase,
  examId: Id,
  patch: ExamReflectionPatch,
  options: ServiceOptions = {},
): Promise<SaveReflectionResult> {
  const { clock, today } = resolveContext(options);
  const tx = db.transaction(['exams', 'examReflections'], 'readwrite');
  const exam = await tx.objectStore('exams').get(examId);
  const store = tx.objectStore('examReflections');
  const finish = async (r: SaveReflectionResult) => {
    await tx.done;
    return r;
  };
  if (!exam) return finish({ ok: false, errors: [{ field: 'exam', message: 'Diese Klassenarbeit gibt es nicht mehr.' }], message: 'Diese Klassenarbeit gibt es nicht mehr.' });
  const existing = (await store.index('byExam').getAll(examId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const merged = mergeExamReflection(existing, exam, patch, today(), clock());
  if (!merged.ok) return finish({ ok: false, errors: merged.errors, message: merged.errors[0]?.message ?? 'Bitte prüf die Antworten noch einmal.' });
  if (!existing && !hasAnyAnswer(merged.reflection)) return finish({ ok: true, saved: false, reflection: null });
  if (merged.changed) await store.put(merged.reflection);
  return finish({ ok: true, saved: merged.changed, reflection: merged.reflection });
}

/** Vorsichtige Hinweise aus eigenen frueheren Antworten; ohne Daten leer. */
export async function recallForNewExam(db: EigenwaertsDatabase, options: RecallOptions = {}): Promise<RecallHint[]> {
  const [reflections, exams] = await Promise.all([db.getAll('examReflections'), db.getAll('exams')]);
  return recallHints(reflections, exams, options);
}
