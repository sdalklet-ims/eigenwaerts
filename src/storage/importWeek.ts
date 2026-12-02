// Anwenden eines Wochenplan-Imports und Entscheiden von Konflikten in der IndexedDB.

import type { Exam, ImportConflict, IsoDateTime, WeekPlanFile, WeeklyAssignment } from '../types';
import { importedAssignmentId } from '../utils/ids';
import { validateWeek, type ValidationIssue } from '../utils/validateWeek';
import type { EigenwaertsDatabase } from './db';
import { planWeekImport, type WeekImportContext, type WeekImportPlan } from './weekImport';

const IMPORT_STORES = [
  'weekSnapshots',
  'assignments',
  'exams',
  'assignmentPackages',
  'examLearningPackages',
  'importConflicts',
] as const;

/**
 * Importiert einen (bereits validierten) Wochenplan. Lesen, Planen und Schreiben
 * geschehen in einer einzigen Transaktion – entweder alles oder nichts.
 */
export async function importWeekPlan(
  db: EigenwaertsDatabase,
  plan: WeekPlanFile,
  now: IsoDateTime = new Date().toISOString(),
): Promise<WeekImportPlan> {
  const tx = db.transaction(IMPORT_STORES, 'readwrite');
  const stores = {
    snapshots: tx.objectStore('weekSnapshots'),
    assignments: tx.objectStore('assignments'),
    exams: tx.objectStore('exams'),
    packages: tx.objectStore('assignmentPackages'),
    examPackages: tx.objectStore('examLearningPackages'),
    conflicts: tx.objectStore('importConflicts'),
  };

  const [snapshots, assignments, examsOfWeek, examsById] = await Promise.all([
    stores.snapshots.index('byWeek').getAll(plan.weekId),
    stores.assignments.index('byWeek').getAll(plan.weekId),
    stores.exams.index('byWeek').getAll(plan.weekId),
    Promise.all(plan.exams.map((e) => stores.exams.get(e.id))),
  ]);
  const exams = dedupe([...examsOfWeek, ...examsById.filter((e): e is Exam => e !== undefined)]);

  const assignmentIds = dedupeIds([
    ...assignments.map((a) => a.id),
    ...plan.tasks.map((t) => importedAssignmentId(plan.weekId, t.id)),
  ]);
  const examIds = exams.map((e) => e.id);

  const [packages, examPackages, conflicts] = await Promise.all([
    Promise.all(assignmentIds.map((id) => stores.packages.index('byAssignment').getAll(id))),
    Promise.all(examIds.map((id) => stores.examPackages.index('byExam').getAll(id))),
    Promise.all([...assignmentIds, ...examIds].map((id) => stores.conflicts.index('byTarget').getAll(id))),
  ]);

  const ctx: WeekImportContext = {
    snapshots,
    assignments,
    exams,
    assignmentPackages: packages.flat(),
    examLearningPackages: examPackages.flat(),
    conflicts: conflicts.flat(),
  };
  const result = planWeekImport(ctx, plan, now);

  const writes: Promise<unknown>[] = [];
  if (result.snapshot) writes.push(stores.snapshots.put(result.snapshot));
  for (const a of result.assignmentsToPut) writes.push(stores.assignments.put(a));
  for (const e of result.examsToPut) writes.push(stores.exams.put(e));
  for (const c of result.conflictsToPut) writes.push(stores.conflicts.put(c));
  await Promise.all([...writes, tx.done]);
  return result;
}

export type WeekImportResult =
  | { ok: true; plan: WeekImportPlan; warnings: ValidationIssue[] }
  | { ok: false; errors: ValidationIssue[]; warnings: ValidationIssue[] };

/** Validiert beliebige JSON-Daten und importiert sie bei Erfolg. Ungueltige Daten werfen nie. */
export async function importWeekFromJson(
  db: EigenwaertsDatabase,
  input: unknown,
  now?: IsoDateTime,
): Promise<WeekImportResult> {
  const validation = validateWeek(input);
  if (!validation.ok) return { ok: false, errors: validation.errors, warnings: validation.warnings };
  const plan = await importWeekPlan(db, validation.data, now);
  return { ok: true, plan, warnings: validation.warnings };
}

export type ConflictDecision = 'uebernehmen' | 'beibehalten';

export type ResolveResult = { ok: true; conflict: ImportConflict } | { ok: false; message: string };

/**
 * Setzt eine Entscheidung des Kindes um. "uebernehmen" aendert nur die schulische
 * Aufgabe/Pruefung; Pakete und andere persoenliche Daten bleiben immer unveraendert.
 */
export async function resolveImportConflict(
  db: EigenwaertsDatabase,
  conflictId: string,
  decision: ConflictDecision,
  now: IsoDateTime = new Date().toISOString(),
): Promise<ResolveResult> {
  const tx = db.transaction(['importConflicts', 'assignments', 'exams'], 'readwrite');
  const conflicts = tx.objectStore('importConflicts');
  const conflict = await conflicts.get(conflictId);

  const finish = async (r: ResolveResult): Promise<ResolveResult> => {
    await tx.done;
    return r;
  };
  if (!conflict) return finish({ ok: false, message: 'Diese Änderung gibt es nicht (mehr).' });
  if (conflict.status !== 'offen') return finish({ ok: false, message: 'Über diese Änderung wurde schon entschieden.' });

  const withdrawn = { weekId: conflict.weekId, revision: conflict.revision, at: now };
  if (decision === 'uebernehmen') {
    switch (conflict.kind) {
      case 'aufgabe-geaendert':
      case 'aufgabe-entfernt': {
        const assignments = tx.objectStore('assignments');
        const current = await assignments.get(conflict.targetId);
        if (!current) return finish({ ok: false, message: 'Die Aufgabe wurde nicht gefunden.' });
        const next: WeeklyAssignment =
          conflict.kind === 'aufgabe-geaendert'
            ? { ...conflict.incoming, createdAt: current.createdAt, updatedAt: now }
            : { ...current, withdrawn, updatedAt: now };
        await assignments.put(next);
        break;
      }
      case 'pruefung-geaendert':
      case 'pruefung-entfernt': {
        const exams = tx.objectStore('exams');
        const current = await exams.get(conflict.targetId);
        if (!current) return finish({ ok: false, message: 'Die Klassenarbeit wurde nicht gefunden.' });
        const next: Exam =
          conflict.kind === 'pruefung-geaendert'
            ? {
                ...conflict.incoming,
                createdAt: current.createdAt,
                firstWeekId: current.firstWeekId,
                weekIds: [...new Set([...current.weekIds, ...conflict.incoming.weekIds])].sort(),
                // Lokale Ergaenzungen des Kindes (Phase 5) gehen beim Uebernehmen nie verloren.
                ...(current.local !== undefined ? { local: current.local } : {}),
                updatedAt: now,
              }
            : { ...current, withdrawn, updatedAt: now };
        await exams.put(next);
        break;
      }
    }
  }
  const resolved: ImportConflict = {
    ...conflict,
    status: decision === 'uebernehmen' ? 'uebernommen' : 'beibehalten',
    resolvedAt: now,
    updatedAt: now,
  };
  await conflicts.put(resolved);
  return finish({ ok: true, conflict: resolved });
}

function dedupe<T extends { id: string }>(items: T[]): T[] {
  return [...new Map(items.map((i) => [i.id, i])).values()];
}

function dedupeIds(ids: string[]): string[] {
  return [...new Set(ids)];
}
