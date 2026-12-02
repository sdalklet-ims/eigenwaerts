// Konflikte zu Klassenarbeiten: anzeigen und entscheiden. Die Entscheidung laeuft ueber das
// bestehende resolveConflictWithPackages (→ resolveImportConflict). Lernpakete, Kalender und
// Reflexionen werden NIE geaendert; danach wird nur gemeldet, was das Kind ansehen koennte.

import type { Id } from '../../../types';
import type { ConflictDecision, EigenwaertsDatabase } from '../../../storage';
import { resolveConflictWithPackages, type ServiceOptions } from '../../homework/services';
import { examConflictView, isAfterExam, isExamConflict, examMarkPlacement, type ExamConflictView } from '../logic';
import { rangesOverlap, rangeOf } from '../../calendar/logic';

/** Offene Konflikte zu Klassenarbeiten (aelteste zuerst). */
export async function listExamConflicts(db: EigenwaertsDatabase, options: { includeResolved?: boolean } = {}): Promise<ExamConflictView[]> {
  const all = options.includeResolved ? await db.getAll('importConflicts') : await db.getAllFromIndex('importConflicts', 'byStatus', 'offen');
  const conflicts = all.filter(isExamConflict).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const views: ExamConflictView[] = [];
  for (const c of conflicts) {
    const count = await db.countFromIndex('examLearningPackages', 'byExam', c.targetId);
    views.push(examConflictView(c, count));
  }
  return views;
}

export interface ExamConflictReport {
  /** Eingeplante Lernpakete, die jetzt nach der Arbeit liegen (bleiben unveraendert). */
  packagesAfterExam: Id[];
  /** Eingeplante Lernpakete, die jetzt die Zeitmarke ueberdecken (bleiben unveraendert). */
  packagesOverlappingMark: Id[];
  /** Eingeplante Lernpakete einer ausgeblendeten Arbeit (bleiben im Kalender). */
  packagesOfWithdrawnExam: Id[];
  message: string | null;
}

export type ResolveExamConflictResult = { ok: true; view: ExamConflictView; report: ExamConflictReport } | { ok: false; message: string };

export async function resolveExamConflict(
  db: EigenwaertsDatabase,
  conflictId: Id,
  decision: ConflictDecision,
  options: ServiceOptions = {},
): Promise<ResolveExamConflictResult> {
  const conflict = await db.get('importConflicts', conflictId);
  if (!conflict || !isExamConflict(conflict)) return { ok: false, message: 'Diese Änderung gibt es nicht (mehr).' };
  const resolved = await resolveConflictWithPackages(db, conflictId, decision, options);
  if (!resolved.ok) return resolved;
  const after = resolved.conflict;
  const report: ExamConflictReport = { packagesAfterExam: [], packagesOverlappingMark: [], packagesOfWithdrawnExam: [], message: null };
  const exam = await db.get('exams', conflict.targetId);
  const packages = await db.getAllFromIndex('examLearningPackages', 'byExam', conflict.targetId);
  if (exam && decision === 'uebernehmen') {
    const mark = examMarkPlacement(exam);
    for (const p of packages) {
      const event = p.calendarEventId ? await db.get('calendarEvents', p.calendarEventId) : undefined;
      if (!event) continue;
      if (exam.withdrawn) report.packagesOfWithdrawnExam.push(p.id);
      else if (isAfterExam(exam, event.date, event.startTime)) report.packagesAfterExam.push(p.id);
      else if (mark && mark.date === event.date && rangesOverlap(rangeOf(mark), rangeOf(event))) report.packagesOverlappingMark.push(p.id);
    }
  }
  const parts: string[] = [];
  if (report.packagesAfterExam.length) parts.push('Ein Teil deiner Lernzeit liegt jetzt nach der Arbeit. Magst du sie dir anschauen?');
  if (report.packagesOverlappingMark.length) parts.push('Eine Lernzeit liegt jetzt genau, wenn die Arbeit beginnt. Magst du sie verschieben?');
  if (report.packagesOfWithdrawnExam.length) parts.push('Deine Lernzeiten zu dieser Arbeit stehen noch im Kalender. Du kannst sie behalten oder herausnehmen.');
  report.message = parts.length ? parts.join(' ') : null;
  return { ok: true, view: examConflictView(isExamConflict(after) ? after : conflict, packages.length), report };
}
