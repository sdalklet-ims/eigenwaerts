// Aufgaben-Aktionen fuer die Oberflaeche. Alle laufen ueber den gemeinsamen Kalender-
// Controller: Planungsschritte (einplanen, verschieben, herausnehmen, Schaetzung, Schere)
// landen im Rueckgaengig-Verlauf; Status, Import und Konflikte werden nur gespeichert.
// Nach jedem Schritt gleicht der Controller Pakete und Kalender ab (syncPackagesWithCalendar).

import type { Id, PackageStatus } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import type { CalendarController } from '../../calendar/state/controller';
import type { ConflictDecision } from '../../../storage';
import type { ManualAssignmentInput, PackageEditResult } from '../logic';
import {
  checkForNewWeeks,
  createManualAssignment,
  cutPackage,
  importLocalWeekFile,
  mergePackages,
  movePackageEvent,
  resolveConflictWithPackages,
  schedulePackage,
  setPackageMinutes,
  setPackageStatus,
  unschedulePackage,
  type CheckOptions,
  type ScheduleRequest,
} from '../services';

const named = (t: string) => `„${t}“`;

export function homeworkActions(db: EigenwaertsDatabase, controller: CalendarController) {
  return {
    /** Einplanen (bzw. Verschieben, falls schon eingeplant). */
    schedule: (packageId: Id, title: string, req: ScheduleRequest) =>
      controller.record(
        (r) => (r.ok && r.action === 'moved' ? `${named(title)} verschoben` : `${named(title)} eingeplant`),
        () => schedulePackage(db, packageId, req),
        { isOk: (r) => r.ok },
      ),

    move: (packageId: Id, title: string, req: ScheduleRequest) =>
      controller.record(`${named(title)} verschoben`, () => movePackageEvent(db, packageId, req), { isOk: (r) => r.ok }),

    unschedule: (packageId: Id, title: string) =>
      controller.record(`${named(title)} zurück zu „Noch einzuplanen“`, () => unschedulePackage(db, packageId), {
        isOk: (r) => r.ok,
      }),

    setMinutes: (packageId: Id, title: string, minutes: number, confirmed = false) =>
      controller.record(`Zeit für ${named(title)} geändert`, () => setPackageMinutes(db, packageId, minutes, { confirmed }), {
        isOk: (r) => r.ok,
      }),

    /** Status ist kein Planungsschritt: er wird gespeichert, aber nicht im Verlauf gefuehrt. */
    setStatus: (packageId: Id, status: PackageStatus) =>
      controller.record('', () => setPackageStatus(db, packageId, status), { history: false }),

    cut: (assignmentId: Id, page: number, confirmed = false) =>
      controller.record<PackageEditResult>(
        (r) => (r.ok ? r.message.replace(/\.$/, '') : 'Geteilt'),
        () => cutPackage(db, assignmentId, page, { confirmed }),
        { isOk: (r) => r.ok },
      ),

    merge: (assignmentId: Id, page: number, confirmed = false) =>
      controller.record<PackageEditResult>(
        (r) => (r.ok ? r.message.replace(/\.$/, '') : 'Zusammengelegt'),
        () => mergePackages(db, assignmentId, page, { confirmed }),
        { isOk: (r) => r.ok },
      ),

    createManual: (input: ManualAssignmentInput) => controller.run(() => createManualAssignment(db, input)),

    importFile: (text: string) => controller.run(() => importLocalWeekFile(db, text)),

    checkWeeks: (options: Omit<CheckOptions, 'db'> = {}) => controller.run(() => checkForNewWeeks({ ...options, db })),

    resolveConflict: (conflictId: Id, decision: ConflictDecision) =>
      controller.run(() => resolveConflictWithPackages(db, conflictId, decision)),
  };
}

export type HomeworkActions = ReturnType<typeof homeworkActions>;
