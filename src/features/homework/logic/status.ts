// Bearbeitungsstand eines Pakets. Der Paketstatus ist die einzige Quelle der Wahrheit:
// Ein Kalendereintrag mit packageRef zeigt (und aendert) immer diesen Status.

import type { AssignmentPackage, CalendarEvent, IsoDateTime, PackageStatus } from '../../../types';

export const PACKAGE_STATUSES: readonly PackageStatus[] = ['offen', 'angefangen', 'geschafft'];

export function isPackageStatus(value: unknown): value is PackageStatus {
  return typeof value === 'string' && (PACKAGE_STATUSES as readonly string[]).includes(value);
}

/**
 * Setzt den Status. "geschafft" setzt completedAt (bleibt erhalten, wenn schon geschafft),
 * jeder andere Status leert completedAt – Zuruecksetzen ist jederzeit moeglich.
 */
export function setStatus(pkg: AssignmentPackage, status: PackageStatus, now: IsoDateTime): AssignmentPackage {
  if (pkg.status === status) return pkg;
  return {
    ...pkg,
    status,
    completedAt: status === 'geschafft' ? now : null,
    updatedAt: now,
  };
}

/** Status, den ein Kalendereintrag anzeigt (null = kein Paket-Eintrag oder Paket fehlt). */
export function statusForEvent(
  event: Pick<CalendarEvent, 'packageRef'>,
  packages: readonly Pick<AssignmentPackage, 'id' | 'status'>[],
): PackageStatus | null {
  const ref = event.packageRef;
  if (!ref || ref.type !== 'assignmentPackage') return null;
  return packages.find((p) => p.id === ref.id)?.status ?? null;
}
