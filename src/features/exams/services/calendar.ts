// Lernpakete im Kalender und Pruefungstermine (IndexedDB).
//
// - Einplanen wie bei Hausaufgabenpaketen: Pruefung mit canPlace ueber den Kalender des
//   Tages (Serien, Horte) PLUS die Startfelder der Klassenarbeiten (Zeitmarken).
// - Ein Paket hat hoechstens einen Eintrag; erneutes Einplanen verschiebt (nie doppelt).
// - Herausnehmen setzt calendarEventId = null; der Status bleibt am Paket.
// - syncExamPackagesWithCalendar gleicht nach Aenderungen im Kalender ab (loescht nie).

import type { CalendarEvent, Exam, ExamLearningPackage, Id, IsoDate, Subject } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { weekDates, type Placeable } from '../../calendar/logic';
import type { PackageBlockInfo } from '../../calendar/state/weekData';
import { loadPlacementContext, resolveContext, type PlacementContext, type ScheduleRequest, type ServiceOptions } from '../../homework/services';
import {
  buildExamCalendarItems,
  examDayText,
  examMarkPlacements,
  examPackageBlockInfo,
  examPackageMinutes,
  examPackagesOf,
  formatExamDate,
  isActiveExam,
  planExamPackageEventChange,
  planExamPackagePlacement,
  sortExams,
  type ExamCalendarItem,
  type ExamSchedulingRejectReason,
} from '../logic';

export interface ExamPlacementContext extends PlacementContext {
  /** Startfelder der Klassenarbeiten an diesem Tag (getrennt von existing). */
  marks: Placeable[];
}

/** Startfelder (Zeitmarken) aller aktiven Klassenarbeiten eines Tages. */
export async function loadExamMarks(db: EigenwaertsDatabase, date: IsoDate): Promise<Placeable[]> {
  const exams = await db.getAllFromIndex('exams', 'byDate', IDBKeyRange.only(date));
  return examMarkPlacements(exams);
}

/** Kalender des Tages (loadPlacementContext) plus Zeitmarken der Klassenarbeiten. */
export async function loadExamPlacementContext(db: EigenwaertsDatabase, date: IsoDate): Promise<ExamPlacementContext> {
  const [base, marks] = await Promise.all([loadPlacementContext(db, date), loadExamMarks(db, date)]);
  return { ...base, marks };
}

export type ExamScheduleResult =
  | { ok: true; action: 'placed' | 'moved'; event: CalendarEvent; pkg: ExamLearningPackage }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string; confirmWithIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: ExamSchedulingRejectReason; message: string; conflictWithIds: Id[] };

function notFound(message = 'Dieses Lernpaket gibt es nicht mehr.'): ExamScheduleResult {
  return { ok: false, needsConfirmation: false, reason: 'not_found', message, conflictWithIds: [] };
}

function inputOf(ctx: ExamPlacementContext, req: ScheduleRequest) {
  return { existing: ctx.existing, horts: ctx.horts, bounds: ctx.bounds, date: req.date, startTime: req.startTime, ...(req.confirmed ? { confirmed: true } : {}) };
}

/**
 * Legt ein Lernpaket in den Kalender (Dauer = Schaetzung). Ist es schon eingeplant, wird der
 * bestehende Eintrag verschoben (action 'moved'). Auch im Hort moeglich.
 */
export async function scheduleExamPackage(
  db: EigenwaertsDatabase,
  packageId: Id,
  req: ScheduleRequest,
  options: ServiceOptions = {},
): Promise<ExamScheduleResult> {
  const ctx = resolveContext(options);
  const pkg = await db.get('examLearningPackages', packageId);
  if (!pkg) return notFound();
  const linked = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  if (linked) return moveExamPackageEvent(db, packageId, req, options);
  const exam = await db.get('exams', pkg.examId);
  if (!exam) return notFound('Die Klassenarbeit zu diesem Lernpaket gibt es nicht mehr.');

  const placement = await loadExamPlacementContext(db, req.date);
  const now = ctx.clock();
  const plan = planExamPackagePlacement(pkg, exam, inputOf(placement, req), placement.marks, now, ctx.makeId);
  if (!plan.ok) return plan;

  const tx = db.transaction(['examLearningPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('examLearningPackages');
  const events = tx.objectStore('calendarEvents');
  const fresh = await packages.get(packageId);
  if (!fresh) {
    await tx.done;
    return notFound();
  }
  if (fresh.calendarEventId && (await events.get(fresh.calendarEventId))) {
    await tx.done;
    return { ok: false, needsConfirmation: false, reason: 'overlaps_task', message: 'Dieses Lernpaket ist schon eingeplant.', conflictWithIds: [fresh.calendarEventId] };
  }
  const next: ExamLearningPackage = { ...fresh, calendarEventId: plan.event.id, updatedAt: now };
  await events.put(plan.event);
  await packages.put(next);
  await tx.done;
  return { ok: true, action: 'placed', event: plan.event, pkg: next };
}

/** Verschiebt den Eintrag eines Lernpakets (Dauer bleibt, Paket bleibt unveraendert). */
export async function moveExamPackageEvent(
  db: EigenwaertsDatabase,
  packageId: Id,
  req: ScheduleRequest,
  options: ServiceOptions = {},
): Promise<ExamScheduleResult> {
  const ctx = resolveContext(options);
  const pkg = await db.get('examLearningPackages', packageId);
  if (!pkg) return notFound();
  const event = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  if (!event) return notFound('Dieses Lernpaket ist noch nicht eingeplant.');
  const exam = await db.get('exams', pkg.examId);
  if (!exam) return notFound('Die Klassenarbeit zu diesem Lernpaket gibt es nicht mehr.');
  const placement = await loadExamPlacementContext(db, req.date);
  const plan = planExamPackageEventChange(event, exam, inputOf(placement, req), placement.marks, ctx.clock());
  if (!plan.ok) return plan;
  await db.put('calendarEvents', plan.event);
  return { ok: true, action: 'moved', event: plan.event, pkg };
}

/** Zurueck zu „Noch einzuplanen“: Eintrag weg, calendarEventId = null. Status bleibt. */
export async function unscheduleExamPackage(
  db: EigenwaertsDatabase,
  packageId: Id,
  options: ServiceOptions = {},
): Promise<{ ok: boolean; pkg: ExamLearningPackage | null }> {
  const { clock } = resolveContext(options);
  const tx = db.transaction(['examLearningPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('examLearningPackages');
  const pkg = await packages.get(packageId);
  if (!pkg) {
    await tx.done;
    return { ok: false, pkg: null };
  }
  if (pkg.calendarEventId) await tx.objectStore('calendarEvents').delete(pkg.calendarEventId);
  const next: ExamLearningPackage = pkg.calendarEventId ? { ...pkg, calendarEventId: null, updatedAt: clock() } : pkg;
  if (next !== pkg) await packages.put(next);
  await tx.done;
  return { ok: true, pkg: next };
}

export interface ExamCalendarSyncReport {
  unlinkedPackageIds: Id[];
  relinkedPackageIds: Id[];
  orphanEventIds: Id[];
  extraEventIds: Id[];
}

/**
 * Gegenstueck zu syncPackagesWithCalendar fuer Lernpakete (jene Funktion beachtet nur
 * packageRef.type 'assignmentPackage'). Fehlt der Eintrag → Paket wieder einzuplanen;
 * ein (z. B. per Rueckgaengig zurueckgeholter) Eintrag wird wieder verbunden. Loescht nie.
 */
export async function syncExamPackagesWithCalendar(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<ExamCalendarSyncReport> {
  const { clock } = resolveContext(options);
  const tx = db.transaction(['examLearningPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('examLearningPackages');
  const [allPackages, allEvents] = await Promise.all([packages.getAll(), tx.objectStore('calendarEvents').getAll()]);
  const now = clock();
  const eventIds = new Set(allEvents.map((e) => e.id));
  const refs = new Map<Id, CalendarEvent[]>();
  for (const e of allEvents) {
    if (e.packageRef?.type !== 'examLearningPackage') continue;
    refs.set(e.packageRef.id, [...(refs.get(e.packageRef.id) ?? []), e]);
  }
  const report: ExamCalendarSyncReport = { unlinkedPackageIds: [], relinkedPackageIds: [], orphanEventIds: [], extraEventIds: [] };
  const known = new Set(allPackages.map((p) => p.id));
  for (const [pkgId, evs] of refs) if (!known.has(pkgId)) report.orphanEventIds.push(...evs.map((e) => e.id));
  for (const pkg of allPackages) {
    const own = (refs.get(pkg.id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id));
    let linkedId = pkg.calendarEventId;
    if (linkedId && !eventIds.has(linkedId)) linkedId = null;
    if (!linkedId && own[0]) linkedId = own[0].id;
    report.extraEventIds.push(...own.filter((e) => e.id !== linkedId).map((e) => e.id));
    if (linkedId === pkg.calendarEventId) continue;
    if (linkedId === null) report.unlinkedPackageIds.push(pkg.id);
    else report.relinkedPackageIds.push(pkg.id);
    await packages.put({ ...pkg, calendarEventId: linkedId, updatedAt: now });
  }
  await tx.done;
  return report;
}

export interface UnscheduledExamPackageItem {
  pkg: ExamLearningPackage;
  /** Geschaetzte Minuten oder null (noch nicht eingeschaetzt → erst schaetzen, dann ziehen). */
  minutes: number | null;
}

export interface UnscheduledExamGroup {
  exam: Exam;
  /** Datum der Arbeit, z. B. „Fr 11. Dez“. */
  dateText: string;
  /** „in 9 Tagen“, „morgen“, „heute“. */
  dayText: string;
  items: UnscheduledExamPackageItem[];
}

/**
 * „Noch einzuplanen“ fuer Lernpakete: wochenuebergreifend, nach Klassenarbeit gruppiert
 * (nach Datum), nur nicht geschaffte Pakete ohne (existierenden) Eintrag, nur aktive Arbeiten
 * ab heute (vergangene Arbeiten nur mit includePast).
 */
export async function listUnscheduledExamPackages(
  db: EigenwaertsDatabase,
  options: ServiceOptions & { includePast?: boolean } = {},
): Promise<UnscheduledExamGroup[]> {
  const { today } = resolveContext(options);
  const day = today();
  const [exams, packages, events] = await Promise.all([db.getAll('exams'), db.getAll('examLearningPackages'), db.getAllKeys('calendarEvents')]);
  const eventIds = new Set<string>(events);
  const groups: UnscheduledExamGroup[] = [];
  for (const exam of sortExams(exams.filter(isActiveExam))) {
    if (!options.includePast && exam.date < day) continue;
    const items = examPackagesOf(packages, exam.id)
      .filter((p) => p.status !== 'geschafft' && (p.calendarEventId === null || !eventIds.has(p.calendarEventId)))
      .map((pkg) => ({ pkg, minutes: examPackageMinutes(pkg) }));
    if (items.length) groups.push({ exam, dateText: formatExamDate(exam.date), dayText: examDayText(exam.date, day), items });
  }
  return groups;
}

/** Pruefungstermine einer Woche (Tageshinweis ohne Uhrzeit, Zeitmarke mit Uhrzeit). */
export async function examCalendarItems(db: EigenwaertsDatabase, weekMondayIso: IsoDate): Promise<ExamCalendarItem[]> {
  const dates = weekDates(weekMondayIso);
  const from = dates[0] ?? weekMondayIso;
  const to = dates[6] ?? weekMondayIso;
  const exams = await db.getAllFromIndex('exams', 'byDate', IDBKeyRange.bound(from, to));
  return buildExamCalendarItems(exams, weekMondayIso);
}

/**
 * Darstellungsdaten fuer Lernpaket-Eintraege im Raster. Gedacht fuer
 * toGridBlocks(view, (e) => homeworkInfo(e) ?? exam.resolve(e)).
 */
export async function loadExamBlockInfo(db: EigenwaertsDatabase): Promise<{ resolve: (event: Pick<CalendarEvent, 'packageRef'>) => PackageBlockInfo | null }> {
  const [packages, exams, subjects] = await Promise.all([
    db.getAll('examLearningPackages'),
    db.getAll('exams'),
    db.getAll('subjects') as Promise<Subject[]>,
  ]);
  const pkgMap = new Map(packages.map((p) => [p.id, p]));
  const examMap = new Map(exams.map((e) => [e.id, e]));
  return { resolve: (event) => examPackageBlockInfo(event, pkgMap, examMap, subjects) };
}
