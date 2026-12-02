// Erzeugung stabiler String-IDs.

import type { Id, WeekId } from '../types';

/** Lokale ID einer importierten Aufgabe – deterministisch, damit Re-Importe dieselbe ID treffen. */
export function importedAssignmentId(weekId: WeekId, taskId: string): Id {
  return `${weekId}:${taskId}`;
}

/** ID eines Wochen-Schnappschusses. */
export function weekSnapshotId(weekId: WeekId, revision: number): Id {
  return `${weekId}@r${revision}`;
}

/** Zufaellige ID fuer lokal erstellte Datensaetze, z.B. newId('paket'). */
export function newId(prefix: string): Id {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}:${random}`;
}
