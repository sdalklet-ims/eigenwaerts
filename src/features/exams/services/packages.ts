// Lernpakete in IndexedDB: anlegen (frei bzw. aus gewaehlten Themen), umbenennen, Themen,
// Schaetzung, Status, Reihenfolge, loeschen, Selbsteinschaetzung.

import type { ExamLearningPackage, Id, PackageStatus, Rating } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services';
import {
  EXAM_PACKAGE_MESSAGES,
  addSelfAssessment,
  buildExamPackage,
  buildPackagesForTopics,
  examPackagesOf,
  followUpOffer,
  nextOrder,
  planExamPackageEventChange,
  renameExamPackage,
  reorderExamPackages,
  setExamPackageEstimate,
  setExamPackageStatus,
  setExamPackageTopics,
  type ExamPackageInput,
  type ExamSchedulingRejectReason,
  type FollowUpOffer,
} from '../logic';
import { loadExamPlacementContext } from './calendar';

export type ExamPackageResult =
  | { ok: true; pkg: ExamLearningPackage; message: string | null }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible' | 'planned'; message: string }
  | {
      ok: false;
      needsConfirmation: false;
      reason: ExamSchedulingRejectReason | 'title' | 'topics' | 'invalid_minutes' | 'invalid_status';
      message: string;
    };

const NOT_FOUND: ExamPackageResult = { ok: false, needsConfirmation: false, reason: 'not_found', message: 'Dieses Lernpaket gibt es nicht mehr.' };
const EXAM_NOT_FOUND: ExamPackageResult = { ok: false, needsConfirmation: false, reason: 'not_found', message: 'Diese Klassenarbeit gibt es nicht mehr.' };

export async function listExamPackages(db: EigenwaertsDatabase, examId: Id): Promise<ExamLearningPackage[]> {
  return examPackagesOf(await db.getAllFromIndex('examLearningPackages', 'byExam', examId), examId);
}

/** Ein frei benanntes Lernpaket (Fall A und B). Ohne plannedMinutes: noch nicht eingeschaetzt. */
export async function createExamPackage(
  db: EigenwaertsDatabase,
  examId: Id,
  input: ExamPackageInput,
  options: ServiceOptions = {},
): Promise<ExamPackageResult> {
  const { clock, makeId } = resolveContext(options);
  const tx = db.transaction(['exams', 'examLearningPackages'], 'readwrite');
  const exam = await tx.objectStore('exams').get(examId);
  if (!exam) {
    await tx.done;
    return EXAM_NOT_FOUND;
  }
  const store = tx.objectStore('examLearningPackages');
  const existing = await store.index('byExam').getAll(examId);
  const built = buildExamPackage(exam, input, nextOrder(existing, examId), { now: clock(), makeId });
  if (built.ok) await store.put(built.pkg);
  await tx.done;
  return built.ok
    ? { ok: true, pkg: built.pkg, message: null }
    : { ok: false, needsConfirmation: false, reason: built.error.reason, message: built.error.message };
}

/** Fall A: je vom Kind gewaehltem Thema ein Paket. Leere Auswahl → nichts. */
export async function createExamPackagesFromTopics(
  db: EigenwaertsDatabase,
  examId: Id,
  selectedTopics: readonly string[],
  options: ServiceOptions = {},
): Promise<{ ok: true; packages: ExamLearningPackage[] } | { ok: false; message: string }> {
  const { clock, makeId } = resolveContext(options);
  const tx = db.transaction(['exams', 'examLearningPackages'], 'readwrite');
  const exam = await tx.objectStore('exams').get(examId);
  if (!exam) {
    await tx.done;
    return { ok: false, message: 'Diese Klassenarbeit gibt es nicht mehr.' };
  }
  const store = tx.objectStore('examLearningPackages');
  const built = buildPackagesForTopics(exam, selectedTopics, await store.index('byExam').getAll(examId), { now: clock(), makeId });
  if (built.ok) for (const p of built.packages) await store.put(p);
  await tx.done;
  return built.ok ? { ok: true, packages: built.packages } : { ok: false, message: built.error.message };
}

async function updatePackage(
  db: EigenwaertsDatabase,
  packageId: Id,
  change: (pkg: ExamLearningPackage, now: string) => Promise<ExamPackageResult> | ExamPackageResult,
  options: ServiceOptions,
): Promise<ExamPackageResult> {
  const { clock } = resolveContext(options);
  const pkg = await db.get('examLearningPackages', packageId);
  if (!pkg) return NOT_FOUND;
  const result = await change(pkg, clock());
  if (result.ok && result.pkg !== pkg) await db.put('examLearningPackages', result.pkg);
  return result;
}

function fromLogic(r: ReturnType<typeof renameExamPackage>): ExamPackageResult {
  return r.ok ? { ok: true, pkg: r.pkg, message: null } : { ok: false, needsConfirmation: false, reason: r.error.reason, message: r.error.message };
}

export function renameExamPackageService(db: EigenwaertsDatabase, packageId: Id, title: string, options: ServiceOptions = {}) {
  return updatePackage(db, packageId, (pkg, now) => fromLogic(renameExamPackage(pkg, title, now)), options);
}

export function setExamPackageTopicsService(db: EigenwaertsDatabase, packageId: Id, topics: readonly string[], options: ServiceOptions = {}) {
  return updatePackage(
    db,
    packageId,
    async (pkg, now) => {
      const exam = await db.get('exams', pkg.examId);
      return exam ? fromLogic(setExamPackageTopics(pkg, exam, topics, now)) : EXAM_NOT_FOUND;
    },
    options,
  );
}

/** Status setzen (Zuruecksetzen jederzeit moeglich). Der Kalender liest diesen Status. */
export function setExamPackageStatusService(db: EigenwaertsDatabase, packageId: Id, status: PackageStatus, options: ServiceOptions = {}) {
  return updatePackage(db, packageId, (pkg, now) => fromLogic(setExamPackageStatus(pkg, status, now)), options);
}

/**
 * Zeitschaetzung (15er-Schritte bis 180). Ist das Paket eingeplant, wird der Eintrag in
 * derselben Transaktion angepasst (Start bleibt); passt es dort nicht, bleibt alles, wie es ist.
 */
export async function setExamPackageMinutes(
  db: EigenwaertsDatabase,
  packageId: Id,
  minutes: number,
  options: ServiceOptions & { confirmed?: boolean } = {},
): Promise<ExamPackageResult> {
  const { clock } = resolveContext(options);
  const pkg = await db.get('examLearningPackages', packageId);
  if (!pkg) return NOT_FOUND;
  const now = clock();
  const estimate = setExamPackageEstimate(pkg, minutes, now);
  if (!estimate.ok) return { ok: false, needsConfirmation: false, reason: estimate.error.reason, message: estimate.error.message };
  const event = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  const exam = await db.get('exams', pkg.examId);
  let updatedEvent = null;
  if (event && exam) {
    const ctx = await loadExamPlacementContext(db, event.date);
    const plan = planExamPackageEventChange(
      event,
      exam,
      { existing: ctx.existing, horts: ctx.horts, bounds: ctx.bounds, date: event.date, startTime: event.startTime, ...(options.confirmed ? { confirmed: true } : {}) },
      ctx.marks,
      now,
      minutes,
    );
    if (!plan.ok) {
      return plan.needsConfirmation
        ? { ok: false, needsConfirmation: true, reason: plan.reason, message: plan.message }
        : { ok: false, needsConfirmation: false, reason: plan.reason, message: `So lange passt es im Kalender gerade nicht. ${plan.message}` };
    }
    updatedEvent = plan.event;
  }
  const tx = db.transaction(['examLearningPackages', 'calendarEvents'], 'readwrite');
  await tx.objectStore('examLearningPackages').put(estimate.pkg);
  if (updatedEvent) await tx.objectStore('calendarEvents').put(updatedEvent);
  await tx.done;
  return { ok: true, pkg: estimate.pkg, message: updatedEvent ? `Der Kalendereintrag dauert jetzt bis ${updatedEvent.endTime} Uhr.` : null };
}

/** Neue Reihenfolge der Lernpakete einer Arbeit. */
export async function reorderExamPackagesService(
  db: EigenwaertsDatabase,
  examId: Id,
  orderedIds: readonly Id[],
  options: ServiceOptions = {},
): Promise<{ ok: true; packages: ExamLearningPackage[] } | { ok: false; message: string }> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('examLearningPackages', 'readwrite');
  const current = await tx.store.index('byExam').getAll(examId);
  const result = reorderExamPackages(current, examId, orderedIds, clock());
  if (result.ok) for (const p of result.packages) await tx.store.put(p);
  await tx.done;
  return result.ok ? { ok: true, packages: examPackagesOf(await db.getAllFromIndex('examLearningPackages', 'byExam', examId), examId) } : result;
}

export type DeleteExamPackageResult =
  | { ok: true; deletedEventId: Id | null }
  | { ok: false; needsConfirmation: true; message: string }
  | { ok: false; needsConfirmation: false; message: string };

/** Loeschen. Eingeplant: nur nach Bestaetigung; dann wird nur sein eigener Eintrag entfernt. */
export async function deleteExamPackage(db: EigenwaertsDatabase, packageId: Id, options: { confirmed?: boolean } = {}): Promise<DeleteExamPackageResult> {
  const tx = db.transaction(['examLearningPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('examLearningPackages');
  const events = tx.objectStore('calendarEvents');
  const pkg = await packages.get(packageId);
  if (!pkg) {
    await tx.done;
    return { ok: true, deletedEventId: null };
  }
  const event = pkg.calendarEventId ? await events.get(pkg.calendarEventId) : undefined;
  const ownEvent = event?.packageRef?.type === 'examLearningPackage' && event.packageRef.id === pkg.id ? event : undefined;
  if (ownEvent && !options.confirmed) {
    await tx.done;
    return { ok: false, needsConfirmation: true, message: EXAM_PACKAGE_MESSAGES.confirmDeletePlanned };
  }
  if (ownEvent) await events.delete(ownEvent.id);
  await packages.delete(pkg.id);
  await tx.done;
  return { ok: true, deletedEventId: ownEvent?.id ?? null };
}

export type SelfAssessmentResult =
  | { ok: true; recorded: boolean; pkg: ExamLearningPackage; offer: FollowUpOffer | null }
  | { ok: false; message: string };

/**
 * Freiwillige Selbsteinschaetzung nach einer Lerneinheit. value null = uebersprungen
 * (nichts wird gespeichert). Bei 😕/😐 kommt nur ein Angebot zurueck – es wird nie
 * automatisch ein Folgepaket angelegt.
 */
export async function recordSelfAssessment(
  db: EigenwaertsDatabase,
  packageId: Id,
  value: Rating | null,
  options: ServiceOptions = {},
): Promise<SelfAssessmentResult> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('examLearningPackages', 'readwrite');
  const pkg = await tx.store.get(packageId);
  if (!pkg) {
    await tx.done;
    return { ok: false, message: 'Dieses Lernpaket gibt es nicht mehr.' };
  }
  const next = addSelfAssessment(pkg, value, clock());
  if (next !== pkg) await tx.store.put(next);
  await tx.done;
  return { ok: true, recorded: next !== pkg, pkg: next, offer: next !== pkg ? followUpOffer(value) : null };
}
