// Klassenarbeiten in IndexedDB: Abfragen, lokale Ergaenzungen, manuelle Arbeiten.
// Importierte Arbeiten werden nie direkt geaendert (repositories.exams.putManual weist sie ab);
// lokale Ergaenzungen schreiben nur das additive Feld Exam.local.

import type { Exam, ExamLearningPackage, Id } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services';
import {
  addTopics,
  applyLocalAdditions,
  buildExamOverview,
  buildManualExam,
  isActiveExam,
  sortExams,
  updateManualExam,
  type ExamFieldError,
  type ExamOverview,
  type LocalAdditionsPatch,
  type ManualExamInput,
} from '../logic';

/** Alle (nicht zurueckgezogenen) Klassenarbeiten, wochenuebergreifend, ein Datensatz je Exam-ID. */
export async function listExams(db: EigenwaertsDatabase, options: { includeWithdrawn?: boolean } = {}): Promise<Exam[]> {
  const all = await db.getAll('exams');
  return sortExams(options.includeWithdrawn ? all : all.filter(isActiveExam));
}

export async function getExam(db: EigenwaertsDatabase, examId: Id): Promise<Exam | undefined> {
  return db.get('exams', examId);
}

/** Uebersicht kommend/vergangen mit Tagen, Fortschritt und Reflexionsstand („heute“ aus options.today). */
export async function loadExamOverview(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<ExamOverview> {
  const { today } = resolveContext(options);
  const [exams, packages, reflections] = await Promise.all([db.getAll('exams'), db.getAll('examLearningPackages'), db.getAll('examReflections')]);
  return buildExamOverview(exams, today(), packages, reflections);
}

export type ExamWriteResult = { ok: true; exam: Exam; message: string | null } | { ok: false; errors: ExamFieldError[]; message: string };

function failed(errors: ExamFieldError[]): ExamWriteResult {
  return { ok: false, errors, message: errors[0]?.message ?? 'Bitte prüf die Angaben noch einmal.' };
}

const NOT_FOUND: ExamWriteResult = failed([{ field: 'exam', message: 'Diese Klassenarbeit gibt es nicht mehr.' }]);

/** Fehlende Angaben einer importierten Arbeit lokal ergaenzen (Import-Inhalt bleibt unveraendert). */
export async function setExamLocalAdditions(
  db: EigenwaertsDatabase,
  examId: Id,
  patch: LocalAdditionsPatch,
  options: ServiceOptions = {},
): Promise<ExamWriteResult> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('exams', 'readwrite');
  const exam = await tx.store.get(examId);
  if (!exam) {
    await tx.done;
    return NOT_FOUND;
  }
  const result = applyLocalAdditions(exam, patch, clock());
  if (result.ok) await tx.store.put(result.exam);
  await tx.done;
  return result.ok ? { ok: true, exam: result.exam, message: null } : failed(result.errors);
}

/** Eigene Themen ergaenzen (Fall B). Importiert → Exam.local.topics, manuell → Exam.topics. */
export async function addExamTopics(
  db: EigenwaertsDatabase,
  examId: Id,
  topics: readonly string[],
  options: ServiceOptions = {},
): Promise<ExamWriteResult> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('exams', 'readwrite');
  const exam = await tx.store.get(examId);
  if (!exam) {
    await tx.done;
    return NOT_FOUND;
  }
  const result = addTopics(exam, topics, clock());
  if (result.ok) await tx.store.put(result.exam);
  await tx.done;
  return result.ok ? { ok: true, exam: result.exam, message: null } : failed(result.errors);
}

/** Klassenarbeit von Hand eintragen ({subject, date, time?, title, topics?}). */
export async function createManualExam(db: EigenwaertsDatabase, input: ManualExamInput, options: ServiceOptions = {}): Promise<ExamWriteResult> {
  const { clock, makeId } = resolveContext(options);
  const built = buildManualExam(input, { now: clock(), makeId });
  if (!built.ok) return failed(built.errors);
  const write = await createRepositories(db).exams.putManual(built.exam);
  if (!write.ok) return failed([{ field: 'exam', message: write.message }]);
  return { ok: true, exam: built.exam, message: 'Die Klassenarbeit ist eingetragen.' };
}

/** Manuelle Klassenarbeit aendern (Lernpakete und Planung bleiben unveraendert). */
export async function editManualExam(
  db: EigenwaertsDatabase,
  examId: Id,
  patch: Partial<ManualExamInput>,
  options: ServiceOptions = {},
): Promise<ExamWriteResult> {
  const { clock } = resolveContext(options);
  const repos = createRepositories(db);
  const exam = await repos.exams.get(examId);
  if (!exam) return NOT_FOUND;
  const updated = updateManualExam(exam, patch, clock());
  if (!updated.ok) return failed(updated.errors);
  const write = await repos.exams.putManual(updated.exam);
  if (!write.ok) return failed([{ field: 'exam', message: write.message }]);
  return { ok: true, exam: updated.exam, message: null };
}

export type DeleteExamResult =
  | { ok: true; deletedPackageIds: Id[]; deletedEventIds: Id[]; deletedReflection: boolean }
  | { ok: false; needsConfirmation: true; message: string; packageCount: number; hasReflection: boolean }
  | { ok: false; needsConfirmation: false; message: string };

/**
 * Manuelle Klassenarbeit loeschen. Haengen Lernpakete oder eine Reflexion daran, nur nach
 * Bestaetigung; dann werden diese (und die Kalendereintraege der Pakete) mitgeloescht.
 */
export async function deleteManualExam(db: EigenwaertsDatabase, examId: Id, options: { confirmed?: boolean } = {}): Promise<DeleteExamResult> {
  const tx = db.transaction(['exams', 'examLearningPackages', 'calendarEvents', 'examReflections'], 'readwrite');
  const exam = await tx.objectStore('exams').get(examId);
  const finish = async <T>(r: T): Promise<T> => {
    await tx.done;
    return r;
  };
  if (!exam) return finish({ ok: true, deletedPackageIds: [], deletedEventIds: [], deletedReflection: false });
  if (exam.source !== 'manual') {
    return finish({ ok: false, needsConfirmation: false, message: 'Importierte Einträge aus dem Wochenplan werden nicht direkt geändert oder gelöscht.' });
  }
  const packages: ExamLearningPackage[] = await tx.objectStore('examLearningPackages').index('byExam').getAll(examId);
  const reflections = await tx.objectStore('examReflections').index('byExam').getAll(examId);
  if ((packages.length || reflections.length) && !options.confirmed) {
    const what = [packages.length === 1 ? 'ein Lernpaket' : packages.length > 1 ? `${packages.length} Lernpakete` : '', reflections.length ? 'dein Zurückschauen' : '']
      .filter(Boolean)
      .join(' und ');
    return finish({
      ok: false,
      needsConfirmation: true,
      message: `Zu dieser Arbeit gibt es ${what}. Soll alles zusammen gelöscht werden?`,
      packageCount: packages.length,
      hasReflection: reflections.length > 0,
    });
  }
  const deletedEventIds: Id[] = [];
  for (const p of packages) {
    if (p.calendarEventId && (await tx.objectStore('calendarEvents').get(p.calendarEventId))) {
      await tx.objectStore('calendarEvents').delete(p.calendarEventId);
      deletedEventIds.push(p.calendarEventId);
    }
    await tx.objectStore('examLearningPackages').delete(p.id);
  }
  for (const r of reflections) await tx.objectStore('examReflections').delete(r.id);
  await tx.objectStore('exams').delete(examId);
  return finish({ ok: true, deletedPackageIds: packages.map((p) => p.id), deletedEventIds, deletedReflection: reflections.length > 0 });
}
