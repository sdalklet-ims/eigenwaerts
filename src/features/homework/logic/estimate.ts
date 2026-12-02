// Zeitschaetzung eines Pakets durch das Kind (keine automatische Schaetzung in V1).
//
// "Noch nicht eingeschaetzt" = estimatedAt === null. plannedMinutes bleibt dann ein
// gueltiger Platzhalter (15), damit alte Pruefungen/Backups unveraendert gelten, wird aber
// nie angezeigt oder zum Einplanen verwendet. Datensaetze ohne Feld (vor Phase 3) gelten
// als eingeschaetzt.

import { PLANNING_STEP_MINUTES, isValidPlannedMinutes, type AssignmentPackage, type IsoDateTime } from '../../../types';

/** Standardangebote beim Schaetzen. */
export const ESTIMATE_OPTIONS = [15, 30, 45, 60] as const;
/** Weitere Werte in 15er-Schritten sind bis hierhin erlaubt. */
export const MAX_PLANNED_MINUTES = 180;
/** Platzhalter fuer noch nicht eingeschaetzte Pakete (nie anzeigen, nie einplanen). */
export const PLACEHOLDER_MINUTES = PLANNING_STEP_MINUTES;

/** Alle waehlbaren Werte: 15, 30, … 180. */
export const ALL_ESTIMATE_OPTIONS: readonly number[] = Array.from(
  { length: MAX_PLANNED_MINUTES / PLANNING_STEP_MINUTES },
  (_, i) => (i + 1) * PLANNING_STEP_MINUTES,
);

export function isEstimated(pkg: Pick<AssignmentPackage, 'estimatedAt' | 'plannedMinutes'>): boolean {
  if (pkg.estimatedAt === null) return false;
  return isValidPlannedMinutes(pkg.plannedMinutes);
}

/** Geschaetzte Minuten oder null (= noch nicht eingeschaetzt). Fuer die Anzeige. */
export function packageMinutes(pkg: Pick<AssignmentPackage, 'estimatedAt' | 'plannedMinutes'>): number | null {
  return isEstimated(pkg) ? pkg.plannedMinutes : null;
}

export function isAllowedEstimate(minutes: number): boolean {
  return isValidPlannedMinutes(minutes) && minutes <= MAX_PLANNED_MINUTES;
}

export const ESTIMATE_MESSAGES = {
  invalid: `Wähle eine Zeit in 15-Minuten-Schritten, höchstens ${MAX_PLANNED_MINUTES / 60} Stunden.`,
  needed: 'Schätz zuerst, wie lange du für dieses Paket brauchst. Dann kannst du es einplanen.',
} as const;

export type EstimateResult = { ok: true; pkg: AssignmentPackage } | { ok: false; reason: 'invalid_minutes'; message: string };

/** Setzt die Schaetzung (15er-Schritte bis 180 Minuten). */
export function setPlannedMinutes(pkg: AssignmentPackage, minutes: number, now: IsoDateTime): EstimateResult {
  if (!isAllowedEstimate(minutes)) return { ok: false, reason: 'invalid_minutes', message: ESTIMATE_MESSAGES.invalid };
  return { ok: true, pkg: { ...pkg, plannedMinutes: minutes, estimatedAt: now, updatedAt: now } };
}

/** Macht ein Paket wieder "noch nicht eingeschaetzt" (z. B. nach dem Zerlegen). */
export function clearEstimate(pkg: AssignmentPackage, now: IsoDateTime): AssignmentPackage {
  return { ...pkg, plannedMinutes: PLACEHOLDER_MINUTES, estimatedAt: null, updatedAt: now };
}
