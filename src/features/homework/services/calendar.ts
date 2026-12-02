// Pakete im Kalender: einplanen, verschieben, herausnehmen, abgleichen, Listen fuer die UI.
//
// Regeln:
// - Ein Paket hat hoechstens einen Kalendereintrag. Erneutes Einplanen eines bereits
//   eingeplanten Pakets verschiebt den bestehenden Eintrag (es entsteht nie ein zweiter).
// - Entfernen des Eintrags setzt calendarEventId = null (Paket wieder „Noch einzuplanen“).
// - Verschieben aendert nur den Eintrag. Der Status bleibt am Paket (eine Quelle der Wahrheit).

import type { AssignmentPackage, CalendarEvent, Id, IsoDate, TimeOfDay, WeekId } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import {
  computeWeekProgress,
  findSubject,
  groupPackagesBySubject,
  planPackageEventChange,
  planPackagePlacement,
  type GroupedPackages,
  type PackageItem,
  type SchedulingRejectReason,
  type WeekProgress,
} from '../logic';
import { resolveContext, type ServiceOptions } from './context';
import { loadPlacementContext } from './placement';

export interface ScheduleRequest {
  date: IsoDate;
  startTime: TimeOfDay;
  /** Rueckfrage (geplante Freizeit) bestaetigt. */
  confirmed?: boolean;
}

export type ScheduleResult =
  | { ok: true; action: 'placed' | 'moved'; event: CalendarEvent; pkg: AssignmentPackage }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string; confirmWithIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: SchedulingRejectReason; message: string; conflictWithIds: Id[] };

function notFound(message = 'Dieses Paket gibt es nicht mehr.'): ScheduleResult {
  return { ok: false, needsConfirmation: false, reason: 'not_found', message, conflictWithIds: [] };
}

/**
 * Legt ein Paket in den Kalender (Dauer = Schaetzung, Titel/Farbe aus dem Fach).
 * Ist es schon eingeplant, wird der bestehende Eintrag verschoben (action 'moved').
 */
export async function schedulePackage(
  db: EigenwaertsDatabase,
  packageId: Id,
  req: ScheduleRequest,
  options: ServiceOptions = {},
): Promise<ScheduleResult> {
  const ctx = resolveContext(options);
  const pkg = await db.get('assignmentPackages', packageId);
  if (!pkg) return notFound();
  const linked = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  if (linked) return movePackageEvent(db, packageId, req, options);

  const assignment = await db.get('assignments', pkg.assignmentId);
  if (!assignment) return notFound('Die Aufgabe zu diesem Paket gibt es nicht mehr.');
  const subjects = await db.getAll('subjects');
  const placement = await loadPlacementContext(db, req.date);
  const now = ctx.clock();
  const plan = planPackagePlacement(
    pkg,
    assignment,
    findSubject(subjects, assignment.subject),
    { ...placement, date: req.date, startTime: req.startTime, ...(req.confirmed ? { confirmed: true } : {}) },
    now,
    ctx.makeId,
  );
  if (!plan.ok) return plan;

  const tx = db.transaction(['assignmentPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('assignmentPackages');
  const events = tx.objectStore('calendarEvents');
  const fresh = await packages.get(packageId);
  if (!fresh) {
    await tx.done;
    return notFound();
  }
  // Schutz gegen gleichzeitiges zweites Einplanen.
  if (fresh.calendarEventId && (await events.get(fresh.calendarEventId))) {
    await tx.done;
    return {
      ok: false,
      needsConfirmation: false,
      reason: 'overlaps_task',
      message: 'Dieses Paket ist schon eingeplant.',
      conflictWithIds: [fresh.calendarEventId],
    };
  }
  const nextPkg: AssignmentPackage = { ...fresh, calendarEventId: plan.event.id, updatedAt: now };
  await events.put(plan.event);
  await packages.put(nextPkg);
  await tx.done;
  return { ok: true, action: 'placed', event: plan.event, pkg: nextPkg };
}

/** Verschiebt den Kalendereintrag eines Pakets (Dauer bleibt, Paket bleibt unveraendert). */
export async function movePackageEvent(
  db: EigenwaertsDatabase,
  packageId: Id,
  req: ScheduleRequest,
  options: ServiceOptions = {},
): Promise<ScheduleResult> {
  const ctx = resolveContext(options);
  const pkg = await db.get('assignmentPackages', packageId);
  if (!pkg) return notFound();
  const event = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  if (!event) return notFound('Dieses Paket ist noch nicht eingeplant.');
  const placement = await loadPlacementContext(db, req.date);
  const plan = planPackageEventChange(
    event,
    { ...placement, date: req.date, startTime: req.startTime, ...(req.confirmed ? { confirmed: true } : {}) },
    ctx.clock(),
  );
  if (!plan.ok) return plan;
  await db.put('calendarEvents', plan.event);
  return { ok: true, action: 'moved', event: plan.event, pkg };
}

/** Nimmt ein Paket aus dem Kalender: Eintrag weg, calendarEventId = null. Status bleibt. */
export async function unschedulePackage(
  db: EigenwaertsDatabase,
  packageId: Id,
  options: ServiceOptions = {},
): Promise<{ ok: boolean; pkg: AssignmentPackage | null }> {
  const { clock } = resolveContext(options);
  const tx = db.transaction(['assignmentPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('assignmentPackages');
  const pkg = await packages.get(packageId);
  if (!pkg) {
    await tx.done;
    return { ok: false, pkg: null };
  }
  if (pkg.calendarEventId) await tx.objectStore('calendarEvents').delete(pkg.calendarEventId);
  const next: AssignmentPackage = pkg.calendarEventId ? { ...pkg, calendarEventId: null, updatedAt: clock() } : pkg;
  if (next !== pkg) await packages.put(next);
  await tx.done;
  return { ok: true, pkg: next };
}

export interface CalendarSyncReport {
  /** Pakete, deren Eintrag fehlte – jetzt wieder „Noch einzuplanen“. */
  unlinkedPackageIds: Id[];
  /** Pakete, die wieder mit ihrem (z. B. per Rueckgaengig zurueckgeholten) Eintrag verbunden wurden. */
  relinkedPackageIds: Id[];
  /** Eintraege, deren Paket fehlt (bleiben unveraendert, nur gemeldet). */
  orphanEventIds: Id[];
  /** Weitere Eintraege fuer ein schon verbundenes Paket (bleiben unveraendert, nur gemeldet). */
  extraEventIds: Id[];
}

/**
 * Gleicht Pakete und Kalender ab, z. B. nachdem im Kalender ein Paket-Eintrag entfernt
 * oder per Rueckgaengig zurueckgeholt wurde. Loescht nie etwas.
 */
export async function syncPackagesWithCalendar(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<CalendarSyncReport> {
  const { clock } = resolveContext(options);
  const tx = db.transaction(['assignmentPackages', 'calendarEvents'], 'readwrite');
  const packages = tx.objectStore('assignmentPackages');
  const [allPackages, allEvents] = await Promise.all([packages.getAll(), tx.objectStore('calendarEvents').getAll()]);
  const now = clock();
  const eventsById = new Map(allEvents.map((e) => [e.id, e]));
  const refs = new Map<Id, CalendarEvent[]>();
  for (const e of allEvents) {
    if (e.packageRef?.type !== 'assignmentPackage') continue;
    refs.set(e.packageRef.id, [...(refs.get(e.packageRef.id) ?? []), e]);
  }
  const report: CalendarSyncReport = { unlinkedPackageIds: [], relinkedPackageIds: [], orphanEventIds: [], extraEventIds: [] };
  const known = new Set(allPackages.map((p) => p.id));
  for (const [pkgId, evs] of refs) if (!known.has(pkgId)) report.orphanEventIds.push(...evs.map((e) => e.id));

  for (const pkg of allPackages) {
    const own = (refs.get(pkg.id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id));
    let linkedId = pkg.calendarEventId;
    if (linkedId && !eventsById.has(linkedId)) linkedId = null;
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

/** Einzuplanen: nicht geschafft, kein (existierender) Kalendereintrag, Aufgabe nicht gestrichen. */
export function isUnscheduled(pkg: AssignmentPackage, existingEventIds: ReadonlySet<Id>): boolean {
  if (pkg.status === 'geschafft') return false;
  return pkg.calendarEventId === null || !existingEventIds.has(pkg.calendarEventId);
}

async function loadWeek(db: EigenwaertsDatabase, weekId: WeekId) {
  const repos = createRepositories(db);
  const [packages, assignments, subjects, events] = await Promise.all([
    repos.assignmentPackages.listByWeek(weekId),
    repos.assignments.listByWeek(weekId),
    repos.subjects.list(),
    repos.calendarEvents.list(),
  ]);
  return { packages, assignments, subjects, eventIds: new Set(events.map((e) => e.id)) };
}

/** „Noch einzuplanen“ einer Woche (Anzeigereihenfolge wie groupPackagesBySubject). */
export async function listUnscheduledPackages(db: EigenwaertsDatabase, weekId: WeekId): Promise<PackageItem[]> {
  const groups = await loadPackageGroups(db, weekId, { onlyUnscheduled: true });
  return [...groups.required, ...groups.optional].flatMap((g) => g.items);
}

/** Pakete einer Woche nach Fach gruppiert, Pflicht und freiwillig getrennt. */
export async function loadPackageGroups(
  db: EigenwaertsDatabase,
  weekId: WeekId,
  options: { onlyUnscheduled?: boolean } = {},
): Promise<GroupedPackages> {
  const { packages, assignments, subjects, eventIds } = await loadWeek(db, weekId);
  const active = assignments.filter((a) => !a.withdrawn);
  const selected = options.onlyUnscheduled ? packages.filter((p) => isUnscheduled(p, eventIds)) : packages;
  return groupPackagesBySubject(selected, active, subjects);
}

/** Fortschritt einer Woche (nur Zahlen, siehe progress.ts fuer die Texte). */
export async function loadWeekProgress(db: EigenwaertsDatabase, weekId: WeekId): Promise<WeekProgress> {
  const { packages, assignments } = await loadWeek(db, weekId);
  return computeWeekProgress(packages, assignments);
}
