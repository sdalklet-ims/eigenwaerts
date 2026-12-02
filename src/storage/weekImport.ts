// Reine Import-Logik fuer Wochenplaene (ohne IndexedDB, voll testbar).
//
// Regeln:
// - Gleiche weekId + revision + gleicher Inhalt → nichts tun (kein Doppelimport).
// - Gleiche revision, anderer Inhalt → abgelehnt (Revision muss erhoeht werden).
// - Niedrigere revision als vorhanden → veraltet, nichts tun.
// - Hoehere revision → neue Aufgaben/Pruefungen werden ergaenzt, Aenderungen und
//   Streichungen an bestehenden werden als Konflikte zurueckgegeben, nie still uebernommen.
// - Pakete und alle persoenlichen Daten werden nie geschrieben.
// - Pruefungen sind wochenuebergreifend ueber ihre Exam-ID eindeutig.

import {
  SCHEMA_VERSIONS,
  type AssignmentPackage,
  type Exam,
  type ExamLearningPackage,
  type ImportConflict,
  type IsoDateTime,
  type WeekPlanExam,
  type WeekPlanFile,
  type WeekPlanTask,
  type WeekSnapshot,
  type WeeklyAssignment,
} from '../types';
import { importedAssignmentId, weekSnapshotId } from '../utils/ids';

export interface WeekImportContext {
  /** Alle vorhandenen Schnappschuesse dieser Woche. */
  snapshots: readonly WeekSnapshot[];
  /** Alle Aufgaben dieser Woche (manuelle werden ignoriert). */
  assignments: readonly WeeklyAssignment[];
  /** Pruefungen mit einer ID aus dem Plan sowie alle, deren weekIds diese Woche enthaelt. */
  exams: readonly Exam[];
  assignmentPackages: readonly AssignmentPackage[];
  examLearningPackages: readonly ExamLearningPackage[];
  /** Bisherige Konflikte zu den betroffenen Aufgaben/Pruefungen. */
  conflicts: readonly ImportConflict[];
}

export type WeekImportStatus = 'neu' | 'aktualisiert' | 'bereits-importiert' | 'veraltet' | 'abgelehnt';

export interface WeekImportSummary {
  addedAssignments: number;
  unchangedAssignments: number;
  addedExams: number;
  unchangedExams: number;
  conflicts: number;
}

export interface WeekImportPlan {
  status: WeekImportStatus;
  weekId: string;
  revision: number;
  /** Hoechste bisher importierte Revision (null = Woche neu). */
  previousRevision: number | null;
  /** Zu speichernder Schnappschuss (null = nichts speichern). */
  snapshot: WeekSnapshot | null;
  assignmentsToPut: WeeklyAssignment[];
  examsToPut: Exam[];
  /** Neue Konflikte und ueberholte alte Konflikte (Status-Aenderung). */
  conflictsToPut: ImportConflict[];
  /** Nur die neu entstandenen offenen Konflikte. */
  conflicts: ImportConflict[];
  /** Pruefungen, die bereits aus einer anderen Woche bekannt sind. */
  knownExamIds: string[];
  summary: WeekImportSummary;
  /** Zusammenfassung auf Deutsch. */
  message: string;
}

const ASSIGNMENT_FIELDS = ['subject', 'material', 'description', 'pages', 'exercises', 'required', 'dueDate', 'withdrawn'] as const;
const EXAM_FIELDS = ['subject', 'date', 'time', 'title', 'topics', 'notes', 'withdrawn'] as const;

const FIELD_LABELS: Record<string, string> = {
  subject: 'Fach',
  material: 'Material',
  description: 'Beschreibung',
  pages: 'Seiten',
  exercises: 'Übungen',
  required: 'Pflicht/freiwillig',
  dueDate: 'Abgabedatum',
  date: 'Datum',
  time: 'Uhrzeit',
  title: 'Titel',
  topics: 'Themen',
  notes: 'Notizen',
  withdrawn: 'gestrichen',
};

/** JSON mit sortierten Schluesseln – fuer inhaltliche Vergleiche. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Inhalt eines Plans ohne reine Metadaten ($schema, updatedAt). */
function planContentKey(plan: WeekPlanFile): string {
  const { $schema: _s, updatedAt: _u, ...content } = plan;
  return stableStringify(content);
}

function comparable(field: string, value: unknown): string {
  if (field === 'pages' && Array.isArray(value)) return stableStringify([...(value as number[])].sort((a, b) => a - b));
  if (field === 'withdrawn') return value ? 'gestrichen' : 'aktiv';
  return stableStringify(value);
}

function diff<T extends object>(current: T, incoming: T, fields: readonly (keyof T & string)[]): string[] {
  return fields.filter((f) => comparable(f, current[f]) !== comparable(f, incoming[f]));
}

function labelFields(fields: string[]): string {
  return fields.map((f) => FIELD_LABELS[f] ?? f).join(', ');
}

export function assignmentFromTask(task: WeekPlanTask, plan: WeekPlanFile, now: IsoDateTime): WeeklyAssignment {
  return {
    id: importedAssignmentId(plan.weekId, task.id),
    schemaVersion: SCHEMA_VERSIONS.weeklyAssignment,
    createdAt: now,
    updatedAt: now,
    source: 'import',
    sourceTaskId: task.id,
    weekId: plan.weekId,
    revision: plan.revision,
    subject: task.subject,
    material: task.material,
    description: task.description,
    pages: [...task.pages],
    exercises: [...task.exercises],
    required: task.required,
    dueDate: task.dueDate,
    importedAt: now,
    withdrawn: null,
  };
}

export function examFromPlan(exam: WeekPlanExam, plan: WeekPlanFile, now: IsoDateTime, existing?: Exam): Exam {
  return {
    id: exam.id,
    schemaVersion: SCHEMA_VERSIONS.exam,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    source: 'import',
    weekId: plan.weekId,
    revision: plan.revision,
    firstWeekId: existing?.firstWeekId ?? plan.weekId,
    weekIds: existing ? union(existing.weekIds, [plan.weekId]) : [plan.weekId],
    subject: exam.subject,
    date: exam.date,
    time: exam.time,
    title: exam.title,
    topics: [...exam.topics],
    notes: exam.notes,
    importedAt: now,
    withdrawn: null,
  };
}

function union(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])].sort();
}

function snapshotOf(plan: WeekPlanFile, now: IsoDateTime): WeekSnapshot {
  return {
    id: weekSnapshotId(plan.weekId, plan.revision),
    schemaVersion: SCHEMA_VERSIONS.weekSnapshot,
    createdAt: now,
    updatedAt: now,
    weekId: plan.weekId,
    revision: plan.revision,
    sourceSchemaVersion: plan.schemaVersion,
    startDate: plan.startDate,
    endDate: plan.endDate,
    importedAt: now,
    data: structuredClone(plan),
  };
}

function conflictId(kind: ImportConflict['kind'], targetId: string, plan: WeekPlanFile): string {
  return `konflikt:${kind}:${targetId}:${weekSnapshotId(plan.weekId, plan.revision)}`;
}

function progressOf(packages: readonly { status: string; calendarEventId: string | null }[]): boolean {
  return packages.some((p) => p.status !== 'offen' || p.calendarEventId !== null);
}

function packageNote(count: number, hasProgress: boolean): string {
  if (count === 0) return '';
  const what = count === 1 ? 'Ein Paket' : `${count} Pakete`;
  return hasProgress
    ? ` ${what} dazu ist schon eingeplant oder bearbeitet und bleibt unverändert.`
    : ` ${what} dazu bleibt unverändert.`;
}

function taskLabel(a: WeeklyAssignment): string {
  return `${a.subject}: ${a.description || a.material || a.sourceTaskId || a.id}`;
}

function emptyPlan(plan: WeekPlanFile, status: WeekImportStatus, previousRevision: number | null, message: string): WeekImportPlan {
  return {
    status,
    weekId: plan.weekId,
    revision: plan.revision,
    previousRevision,
    snapshot: null,
    assignmentsToPut: [],
    examsToPut: [],
    conflictsToPut: [],
    conflicts: [],
    knownExamIds: [],
    summary: { addedAssignments: 0, unchangedAssignments: 0, addedExams: 0, unchangedExams: 0, conflicts: 0 },
    message,
  };
}

/** Berechnet, was ein Import schreiben wuerde – ohne Seiteneffekte. */
export function planWeekImport(ctx: WeekImportContext, plan: WeekPlanFile, now: IsoDateTime): WeekImportPlan {
  const weekSnapshots = ctx.snapshots.filter((s) => s.weekId === plan.weekId);
  const previousRevision = weekSnapshots.length ? Math.max(...weekSnapshots.map((s) => s.revision)) : null;

  const same = weekSnapshots.find((s) => s.revision === plan.revision);
  if (same) {
    return planContentKey(same.data) === planContentKey(plan)
      ? emptyPlan(plan, 'bereits-importiert', previousRevision, `${plan.weekId} (Revision ${plan.revision}) ist bereits importiert.`)
      : emptyPlan(
          plan,
          'abgelehnt',
          previousRevision,
          `${plan.weekId} Revision ${plan.revision} wurde bereits mit anderem Inhalt importiert. Für Korrekturen muss die Revision erhöht werden.`,
        );
  }
  if (previousRevision !== null && plan.revision < previousRevision) {
    return emptyPlan(
      plan,
      'veraltet',
      previousRevision,
      `${plan.weekId} Revision ${plan.revision} ist älter als die bereits importierte Revision ${previousRevision}.`,
    );
  }

  const result = emptyPlan(plan, previousRevision === null ? 'neu' : 'aktualisiert', previousRevision, '');
  result.snapshot = snapshotOf(plan, now);

  const newConflicts: ImportConflict[] = [];
  /** Ziele, deren Inhalt jetzt mit dem Plan uebereinstimmt (alte offene Konflikte werden ueberholt). */
  const settledTargets = new Set<string>();

  const keptBefore = (kind: ImportConflict['kind'], targetId: string, incomingKey: string | null) =>
    ctx.conflicts.some(
      (c) =>
        c.status === 'beibehalten' &&
        c.kind === kind &&
        c.targetId === targetId &&
        (incomingKey === null ||
          ('incoming' in c && stableStringify(contentOf(c.incoming)) === incomingKey)),
    );

  // --- Aufgaben ---
  const imported = ctx.assignments.filter((a) => a.source === 'import' && a.weekId === plan.weekId);
  const byId = new Map(imported.map((a) => [a.id, a]));
  const planIds = new Set<string>();

  for (const task of plan.tasks) {
    const incoming = assignmentFromTask(task, plan, now);
    planIds.add(incoming.id);
    const current = byId.get(incoming.id);
    if (!current) {
      result.assignmentsToPut.push(incoming);
      result.summary.addedAssignments++;
      continue;
    }
    const changed = diff(current, incoming, ASSIGNMENT_FIELDS);
    if (changed.length === 0) {
      result.summary.unchangedAssignments++;
      settledTargets.add(current.id);
      continue;
    }
    if (keptBefore('aufgabe-geaendert', current.id, stableStringify(contentOf(incoming)))) continue;
    const packages = ctx.assignmentPackages.filter((p) => p.assignmentId === current.id);
    const hasProgress = progressOf(packages);
    newConflicts.push({
      ...conflictBase('aufgabe-geaendert', current.id, plan, now, packages.map((p) => p.id), hasProgress),
      kind: 'aufgabe-geaendert',
      changedFields: changed,
      current,
      incoming: { ...incoming, createdAt: current.createdAt },
      message:
        `Im Wochenplan ${plan.weekId} (Revision ${plan.revision}) hat sich die Aufgabe „${taskLabel(current)}“ geändert: ${labelFields(changed)}.` +
        packageNote(packages.length, hasProgress),
    });
  }

  for (const current of imported) {
    if (planIds.has(current.id) || current.withdrawn) continue;
    if (keptBefore('aufgabe-entfernt', current.id, null)) continue;
    const packages = ctx.assignmentPackages.filter((p) => p.assignmentId === current.id);
    const hasProgress = progressOf(packages);
    newConflicts.push({
      ...conflictBase('aufgabe-entfernt', current.id, plan, now, packages.map((p) => p.id), hasProgress),
      kind: 'aufgabe-entfernt',
      current,
      message:
        `Die Aufgabe „${taskLabel(current)}“ steht im Wochenplan ${plan.weekId} (Revision ${plan.revision}) nicht mehr.` +
        packageNote(packages.length, hasProgress),
    });
  }

  // --- Pruefungen (wochenuebergreifend ueber die Exam-ID) ---
  const examsById = new Map(ctx.exams.map((e) => [e.id, e]));
  const planExamIds = new Set(plan.exams.map((e) => e.id));

  for (const planExam of plan.exams) {
    const current = examsById.get(planExam.id);
    if (!current) {
      result.examsToPut.push(examFromPlan(planExam, plan, now));
      result.summary.addedExams++;
      continue;
    }
    if (current.weekIds.some((w) => w !== plan.weekId)) result.knownExamIds.push(current.id);

    const incoming = examFromPlan(planExam, plan, now, current);
    const changed = diff(current, incoming, EXAM_FIELDS);
    const weekIdsChanged = stableStringify(current.weekIds) !== stableStringify(incoming.weekIds);
    if (weekIdsChanged) {
      // Nur Metadaten: diese Woche fuehrt die Pruefung (auch) auf. Inhalt bleibt unveraendert.
      result.examsToPut.push({ ...current, weekIds: incoming.weekIds, updatedAt: now });
    }
    if (changed.length === 0) {
      result.summary.unchangedExams++;
      settledTargets.add(current.id);
      continue;
    }
    if (keptBefore('pruefung-geaendert', current.id, stableStringify(contentOf(incoming)))) continue;
    const packages = ctx.examLearningPackages.filter((p) => p.examId === current.id);
    const hasProgress = progressOf(packages);
    newConflicts.push({
      ...conflictBase('pruefung-geaendert', current.id, plan, now, packages.map((p) => p.id), hasProgress),
      kind: 'pruefung-geaendert',
      changedFields: changed,
      current,
      incoming,
      message:
        `Im Wochenplan ${plan.weekId} (Revision ${plan.revision}) stehen andere Angaben zur Klassenarbeit „${current.title}“: ${labelFields(changed)}.` +
        packageNote(packages.length, hasProgress),
    });
  }

  for (const current of ctx.exams) {
    if (current.source !== 'import' || planExamIds.has(current.id) || current.withdrawn) continue;
    if (!current.weekIds.includes(plan.weekId)) continue;
    const otherWeeks = current.weekIds.filter((w) => w !== plan.weekId);
    if (otherWeeks.length > 0) {
      // Andere Wochen fuehren sie weiter auf: nur die Wochenzuordnung anpassen.
      result.examsToPut.push({ ...current, weekIds: otherWeeks, updatedAt: now });
      continue;
    }
    if (keptBefore('pruefung-entfernt', current.id, null)) continue;
    const packages = ctx.examLearningPackages.filter((p) => p.examId === current.id);
    const hasProgress = progressOf(packages);
    newConflicts.push({
      ...conflictBase('pruefung-entfernt', current.id, plan, now, packages.map((p) => p.id), hasProgress),
      kind: 'pruefung-entfernt',
      current,
      message:
        `Die Klassenarbeit „${current.title}“ steht im Wochenplan ${plan.weekId} (Revision ${plan.revision}) nicht mehr.` +
        packageNote(packages.length, hasProgress),
    });
  }

  // --- Alte offene Konflikte dieser Woche ueberholen ---
  const newTargets = new Set(newConflicts.map((c) => c.targetId));
  for (const old of ctx.conflicts) {
    if (old.status !== 'offen' || old.weekId !== plan.weekId || old.revision >= plan.revision) continue;
    if (newTargets.has(old.targetId) || settledTargets.has(old.targetId)) {
      result.conflictsToPut.push({ ...old, status: 'ueberholt', resolvedAt: now, updatedAt: now });
    }
  }

  result.conflicts = newConflicts;
  result.conflictsToPut.push(...newConflicts);
  result.summary.conflicts = newConflicts.length;
  result.message = summarize(result);
  return result;
}

function contentOf(record: WeeklyAssignment | Exam): Record<string, unknown> {
  const fields: readonly string[] = 'sourceTaskId' in record ? ASSIGNMENT_FIELDS : EXAM_FIELDS;
  const src = record as unknown as Record<string, unknown>;
  return Object.fromEntries(fields.map((f) => [f, comparable(f, src[f])]));
}

function conflictBase(
  kind: ImportConflict['kind'],
  targetId: string,
  plan: WeekPlanFile,
  now: IsoDateTime,
  affectedPackageIds: string[],
  hasProgress: boolean,
) {
  return {
    id: conflictId(kind, targetId, plan),
    schemaVersion: SCHEMA_VERSIONS.importConflict,
    createdAt: now,
    updatedAt: now,
    weekId: plan.weekId,
    revision: plan.revision,
    targetId,
    status: 'offen' as const,
    resolvedAt: null,
    affectedPackageIds,
    hasProgress,
  };
}

function summarize(p: WeekImportPlan): string {
  const s = p.summary;
  const head =
    p.status === 'neu'
      ? `${p.weekId} wurde importiert.`
      : `${p.weekId} wurde auf Revision ${p.revision} aktualisiert (vorher ${p.previousRevision ?? '–'}).`;
  const parts = [
    `${s.addedAssignments} neue Aufgabe${s.addedAssignments === 1 ? '' : 'n'}`,
    `${s.addedExams} neue Klassenarbeit${s.addedExams === 1 ? '' : 'en'}`,
  ];
  if (p.knownExamIds.length) parts.push(`${p.knownExamIds.length} bereits bekannte Klassenarbeit${p.knownExamIds.length === 1 ? '' : 'en'}`);
  const conflicts = s.conflicts
    ? ` ${s.conflicts} Änderung${s.conflicts === 1 ? '' : 'en'} warte${s.conflicts === 1 ? 't' : 'n'} auf eine Entscheidung.`
    : '';
  return `${head} ${parts.join(', ')}.${conflicts}`;
}
