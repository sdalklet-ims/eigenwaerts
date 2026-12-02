// Persoenliche Planung: Pakete, die das Kind selbst aus Aufgaben bzw.
// Klassenarbeiten bildet. Werden von Importen nie veraendert.

import type { BaseRecord, Id, IsoDateTime, PackageStatus, Rating, WeekId } from './common';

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
  /** Vielfaches von 15, mindestens 15. Nur aussagekraeftig, wenn das Paket eingeschaetzt ist (siehe estimatedAt). */
  plannedMinutes: number;
  /**
   * Zeitpunkt der Zeitschaetzung durch das Kind (Phase 3, additiv, optional).
   * null = noch nicht eingeschaetzt (plannedMinutes ist dann nur ein Platzhalter).
   * Fehlt das Feld (aeltere Datensaetze), gilt plannedMinutes als eingeschaetzt.
   */
  estimatedAt?: IsoDateTime | null;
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
  /**
   * Zeitschaetzung durch das Kind (Phase 5, additiv, optional – gleiches Muster wie
   * AssignmentPackage.estimatedAt). null = noch nicht eingeschaetzt; fehlt das Feld
   * (aeltere Datensaetze), gilt plannedMinutes als eingeschaetzt.
   */
  estimatedAt?: IsoDateTime | null;
  status: PackageStatus;
  order: number;
  calendarEventId: Id | null;
  completedAt: IsoDateTime | null;
  /**
   * Freiwillige Selbsteinschaetzungen nach Lerneinheiten (Phase 5, additiv, optional).
   * Nur echte Antworten; Ueberspringen speichert nichts. Kein Test, keine Note.
   */
  selfAssessments?: ExamSelfAssessment[];
}

/** „Wie sicher fühlst du dich jetzt?“ – 😕 = 1, 😐 = 3, 😊 = 5 (siehe profile/logic/rating). */
export interface ExamSelfAssessment {
  value: Rating;
  at: IsoDateTime;
}

/** Prueft das 15-Minuten-Raster. */
export function isValidPlannedMinutes(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= PLANNING_STEP_MINUTES && minutes % PLANNING_STEP_MINUTES === 0;
}
