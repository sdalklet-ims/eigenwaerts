// Duenne Fassade ueber die bestehenden Paket-Dienste beider Arten, damit „Heute“ nicht
// zwischen Hausaufgabenpaketen und Lernpaketen unterscheiden muss.
//
// - Status steht nur am Paket (eine Quelle der Wahrheit); Abhaken ist jederzeit umkehrbar
//   (setItemStatus(ref, 'offen' | 'angefangen')). Pflicht/freiwillig bleibt unberuehrt.
// - Neu einplanen/verschieben: schedulePackage bzw. scheduleExamPackage (bereits eingeplant →
//   der bestehende Eintrag wird verschoben, nie doppelt). Gleiche Kollisionsregeln wie im
//   Kalender; geplante Freizeit nur nach Rueckfrage (confirmed).
// - Zurueck in den Aufgabenbereich: unschedulePackage bzw. unscheduleExamPackage
//   (nur der Eintrag geht, Paket und Status bleiben).
// Hinweis: Diese Dienste schreiben direkt; den Rueckgaengig-Verlauf des Kalenders fuehrt die UI
// (z. B. ueber den Kalender-Controller), falls gewuenscht.

import type { AssignmentPackage, CalendarEvent, ExamLearningPackage, Id, IsoDate, PackageStatus, TimeOfDay } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { scheduleExamPackage, setExamPackageStatusService, unscheduleExamPackage } from '../../exams/services';
import type { ExamSchedulingRejectReason } from '../../exams/logic';
import { schedulePackage, setPackageStatus, unschedulePackage, type ServiceOptions } from '../../homework/services';
import { isPackageStatus } from '../../homework/logic';
import type { ItemRef } from '../logic';

export type AnyPackage = AssignmentPackage | ExamLearningPackage;

export type ItemStatusResult =
  | { ok: true; ref: ItemRef; status: PackageStatus; completedAt: string | null; pkg: AnyPackage }
  | { ok: false; message: string };

const NOT_FOUND = 'Dieses Paket gibt es nicht mehr.';

/** Stand setzen (offen / angefangen / geschafft). Umkehrbar, aendert nur das Paket. */
export async function setItemStatus(
  db: EigenwaertsDatabase,
  ref: ItemRef,
  status: PackageStatus,
  options: ServiceOptions = {},
): Promise<ItemStatusResult> {
  if (!isPackageStatus(status)) return { ok: false, message: 'Diesen Stand gibt es nicht.' };
  const r =
    ref.type === 'assignmentPackage'
      ? await setPackageStatus(db, ref.id, status, options)
      : await setExamPackageStatusService(db, ref.id, status, options);
  if (!r.ok) return { ok: false, message: r.message };
  return { ok: true, ref, status: r.pkg.status, completedAt: r.pkg.completedAt, pkg: r.pkg };
}

export interface RescheduleRequest {
  date: IsoDate;
  startTime: TimeOfDay;
  /** Rueckfrage (geplante Freizeit) bestaetigt. */
  confirmed?: boolean;
}

export type RescheduleResult =
  | { ok: true; action: 'placed' | 'moved'; ref: ItemRef; event: CalendarEvent }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string; confirmWithIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: ExamSchedulingRejectReason; message: string; conflictWithIds: Id[] };

/** Neuen Zeitpunkt (auch an einem anderen Tag) fuer ein Paket waehlen. Nur auf Wunsch des Kindes. */
export async function rescheduleItem(
  db: EigenwaertsDatabase,
  ref: ItemRef,
  req: RescheduleRequest,
  options: ServiceOptions = {},
): Promise<RescheduleResult> {
  const r = ref.type === 'assignmentPackage' ? await schedulePackage(db, ref.id, req, options) : await scheduleExamPackage(db, ref.id, req, options);
  if (!r.ok) return r;
  return { ok: true, action: r.action, ref, event: r.event };
}

export type MoveBackResult = { ok: true; ref: ItemRef; pkg: AnyPackage } | { ok: false; message: string };

/** Vorlaeufig zurueck zu „Noch einzuplanen“: Eintrag weg, Paket und Status bleiben. */
export async function moveBackToTray(db: EigenwaertsDatabase, ref: ItemRef, options: ServiceOptions = {}): Promise<MoveBackResult> {
  const r = ref.type === 'assignmentPackage' ? await unschedulePackage(db, ref.id, options) : await unscheduleExamPackage(db, ref.id, options);
  return r.ok && r.pkg ? { ok: true, ref, pkg: r.pkg } : { ok: false, message: NOT_FOUND };
}
