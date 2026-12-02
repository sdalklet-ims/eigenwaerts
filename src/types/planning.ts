// Persoenliche Planung: Pakete, die das Kind selbst aus Aufgaben bzw.
// Klassenarbeiten bildet. Werden von Importen nie veraendert.

import type { BaseRecord, Id, IsoDateTime, PackageStatus, WeekId } from './common';

/** Raster fuer geplante Minuten. */
export const PLANNING_STEP_MINUTES = 15;

/** Teilpaket einer schulischen Aufgabe. */
export interface AssignmentPackage extends BaseRecord {
  /** Verweis auf die urspruengliche Aufgabe (WeeklyAssignment.id). */
  assignmentId: Id;
  /** Woche der Aufgabe (fuer Abfragen nach Woche). */
  weekId: WeekId;
  title: string | null;
  /** Seiten aus der Aufgabe, die dieses Paket umfasst. */
  pages: number[];
  /** Vielfaches von 15, mindestens 15. */
  plannedMinutes: number;
  required: boolean;
  status: PackageStatus;
  /** Reihenfolge innerhalb der Aufgabe. */
  order: number;
  /** Optionale Kalenderzuordnung. */
  calendarEventId: Id | null;
  completedAt: IsoDateTime | null;
}

/** Lernpaket zur Vorbereitung auf eine Klassenarbeit. */
export interface ExamLearningPackage extends BaseRecord {
  examId: Id;
  title: string;
  /** Themen der Arbeit, die dieses Paket behandelt. */
  topics: string[];
  plannedMinutes: number;
  status: PackageStatus;
  order: number;
  calendarEventId: Id | null;
  completedAt: IsoDateTime | null;
}

/** Prueft das 15-Minuten-Raster. */
export function isValidPlannedMinutes(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= PLANNING_STEP_MINUTES && minutes % PLANNING_STEP_MINUTES === 0;
}
