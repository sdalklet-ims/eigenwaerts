// Pakete in IndexedDB: Standard-Pakete anlegen, zerlegen/zusammenlegen, Schaetzung und Status.
// Schritte, die mehrere Stores betreffen, laufen in einer Transaktion.

import type { AssignmentPackage, Id, PackageStatus, WeekId } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import {
  createDefaultPackage,
  cutAfter,
  isPackageStatus,
  mergeAt,
  planPackageEventChange,
  setPlannedMinutes,
  setStatus,
  type PackageEditOptions,
  type PackageEditResult,
  type SchedulingRejectReason,
} from '../logic';
import { resolveContext, type ServiceOptions } from './context';
import { loadPlacementContext } from './placement';

/**
 * Legt fuer jede (nicht gestrichene) Aufgabe der Woche ohne Paket das Standard-Paket an.
 * Idempotent: Aufgaben mit Paketen bleiben unberuehrt, die Paket-ID ist deterministisch.
 */
export async function ensureDefaultPackages(
  db: EigenwaertsDatabase,
  weekId: WeekId,
  options: ServiceOptions = {},
): Promise<AssignmentPackage[]> {
  const { clock } = resolveContext(options);
  const tx = db.transaction(['assignments', 'assignmentPackages'], 'readwrite');
  const packages = tx.objectStore('assignmentPackages');
  const assignments = await tx.objectStore('assignments').index('byWeek').getAll(weekId);
  const created: AssignmentPackage[] = [];
  const now = clock();
  for (const a of assignments) {
    if (a.withdrawn) continue;
    const existing = await packages.index('byAssignment').count(a.id);
    if (existing > 0) continue;
    const pkg = createDefaultPackage(a, now);
    if (await packages.get(pkg.id)) continue;
    await packages.put(pkg);
    created.push(pkg);
  }
  await tx.done;
  return created;
}

async function applyEdit(
  db: EigenwaertsDatabase,
  assignmentId: Id,
  edit: (packages: AssignmentPackage[]) => PackageEditResult,
): Promise<PackageEditResult> {
  const tx = db.transaction(['assignmentPackages', 'calendarEvents'], 'readwrite');
  const store = tx.objectStore('assignmentPackages');
  const events = tx.objectStore('calendarEvents');
  const current = await store.index('byAssignment').getAll(assignmentId);
  const result = edit(current);
  if (result.ok) {
    for (const id of result.removeIds) await store.delete(id);
    for (const p of result.put) await store.put(p);
    for (const id of result.removeCalendarEventIds) await events.delete(id);
  }
  await tx.done;
  return result;
}

/** Schere: teilt das Paket hinter `page`. Siehe cutAfter. */
export function cutPackage(
  db: EigenwaertsDatabase,
  assignmentId: Id,
  page: number,
  options: ServiceOptions & PackageEditOptions = {},
): Promise<PackageEditResult> {
  const ctx = resolveContext(options);
  return applyEdit(db, assignmentId, (packages) => cutAfter(packages, assignmentId, page, ctx, options));
}

/** Trennung nach `page` rueckgaengig machen. Siehe mergeAt. */
export function mergePackages(
  db: EigenwaertsDatabase,
  assignmentId: Id,
  page: number,
  options: ServiceOptions & PackageEditOptions = {},
): Promise<PackageEditResult> {
  const ctx = resolveContext(options);
  return applyEdit(db, assignmentId, (packages) => mergeAt(packages, assignmentId, page, ctx, options));
}

export type PackageUpdateResult =
  | { ok: true; pkg: AssignmentPackage; message: string | null }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string }
  | { ok: false; needsConfirmation: false; reason: SchedulingRejectReason | 'invalid_minutes' | 'invalid_status'; message: string };

const NOT_FOUND: PackageUpdateResult = {
  ok: false,
  needsConfirmation: false,
  reason: 'not_found',
  message: 'Dieses Paket gibt es nicht mehr.',
};

/**
 * Zeitschaetzung setzen (15er-Schritte bis 180). Ist das Paket eingeplant, wird der
 * Kalendereintrag in derselben Transaktion auf die neue Dauer angepasst (Start bleibt);
 * passt die neue Dauer dort nicht hin, bleibt alles unveraendert und es kommt ein Hinweis.
 */
export async function setPackageMinutes(
  db: EigenwaertsDatabase,
  packageId: Id,
  minutes: number,
  options: ServiceOptions & { confirmed?: boolean } = {},
): Promise<PackageUpdateResult> {
  const { clock } = resolveContext(options);
  const pkg = await db.get('assignmentPackages', packageId);
  if (!pkg) return NOT_FOUND;
  const now = clock();
  const estimate = setPlannedMinutes(pkg, minutes, now);
  if (!estimate.ok) return { ok: false, needsConfirmation: false, reason: estimate.reason, message: estimate.message };

  const event = pkg.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
  let updatedEvent = null;
  if (event) {
    const placement = await loadPlacementContext(db, event.date);
    const plan = planPackageEventChange(
      event,
      { ...placement, date: event.date, startTime: event.startTime, ...(options.confirmed ? { confirmed: true } : {}) },
      now,
      minutes,
    );
    if (!plan.ok) {
      return plan.needsConfirmation
        ? { ok: false, needsConfirmation: true, reason: plan.reason, message: plan.message }
        : {
            ok: false,
            needsConfirmation: false,
            reason: plan.reason,
            message: `So lange passt es im Kalender gerade nicht. ${plan.message}`,
          };
    }
    updatedEvent = plan.event;
  }

  const tx = db.transaction(['assignmentPackages', 'calendarEvents'], 'readwrite');
  await tx.objectStore('assignmentPackages').put(estimate.pkg);
  if (updatedEvent) await tx.objectStore('calendarEvents').put(updatedEvent);
  await tx.done;
  return {
    ok: true,
    pkg: estimate.pkg,
    message: updatedEvent ? `Der Kalendereintrag dauert jetzt bis ${updatedEvent.endTime} Uhr.` : null,
  };
}

/** Status setzen (offen/angefangen/geschafft, Zuruecksetzen moeglich). Kalender liest diesen Status. */
export async function setPackageStatus(
  db: EigenwaertsDatabase,
  packageId: Id,
  status: PackageStatus,
  options: ServiceOptions = {},
): Promise<PackageUpdateResult> {
  if (!isPackageStatus(status)) {
    return { ok: false, needsConfirmation: false, reason: 'invalid_status', message: 'Diesen Stand gibt es nicht.' };
  }
  const { clock } = resolveContext(options);
  const tx = db.transaction('assignmentPackages', 'readwrite');
  const pkg = await tx.store.get(packageId);
  if (!pkg) {
    await tx.done;
    return NOT_FOUND;
  }
  const next = setStatus(pkg, status, clock());
  if (next !== pkg) await tx.store.put(next);
  await tx.done;
  return { ok: true, pkg: next, message: null };
}
