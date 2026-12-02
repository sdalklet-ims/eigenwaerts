// Kalender: Termine, wiederkehrende Termine und Hort-Rahmen.

import type { BaseRecord, Id, IsoDate, TimeOfDay, Weekday } from './common';

/**
 * Kollisionsklassen:
 * - exklusiv: belegt die Zeit vollstaendig (Schule, Sport, Tanzen); nichts darf ueberlappen.
 * - rahmen:   Zeitfenster, in das Aufgaben gelegt werden duerfen (Hort).
 * - aufgabe:  eingeplantes Aufgaben- oder Lernpaket.
 * - flexibel: frei verschiebbar, darf ueberdeckt werden (Spielen, Freizeit).
 */
export type CollisionClass = 'exklusiv' | 'rahmen' | 'aufgabe' | 'flexibel';

export type EventKind =
  | 'schule'
  | 'sport'
  | 'tanzen'
  | 'hort'
  | 'aufgabe'
  | 'lernen'
  | 'spielen'
  | 'freizeit'
  | 'sonstiges';

/** Standard-Kollisionsklasse je Terminart (kann pro Termin bewusst abweichen). */
export const DEFAULT_COLLISION_CLASS: Readonly<Record<EventKind, CollisionClass>> = {
  schule: 'exklusiv',
  sport: 'exklusiv',
  tanzen: 'exklusiv',
  hort: 'rahmen',
  aufgabe: 'aufgabe',
  lernen: 'aufgabe',
  spielen: 'flexibel',
  freizeit: 'flexibel',
  sonstiges: 'flexibel',
};

/** Wiederkehrender Termin (z.B. jeden Dienstag Sport). */
export interface RecurringEvent extends BaseRecord {
  title: string;
  kind: EventKind;
  collisionClass: CollisionClass;
  weekdays: Weekday[];
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  validFrom: IsoDate;
  /** null = ohne Enddatum. */
  validUntil: IsoDate | null;
  /** Einzelne Tage, an denen der Termin ausfaellt. */
  exceptionDates: IsoDate[];
  active: boolean;
}

/** Verweis eines Kalendereintrags auf ein Paket. */
export type PackageRef =
  | { type: 'assignmentPackage'; id: Id }
  | { type: 'examLearningPackage'; id: Id };

/** Konkreter Kalendereintrag an einem Tag. */
export interface CalendarEvent extends BaseRecord {
  title: string;
  kind: EventKind;
  collisionClass: CollisionClass;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Gesetzt, wenn der Eintrag aus einem wiederkehrenden Termin entstand. */
  recurringEventId: Id | null;
  /** Gesetzt bei Kollisionsklasse 'aufgabe'. */
  packageRef: PackageRef | null;
  /** Hort-Rahmen, in dem der Eintrag liegt (optional). */
  hortContainerId: Id | null;
  notes: string | null;
}

/** Hort-Zeitfenster an einem Tag (Kollisionsklasse immer 'rahmen'). */
export interface HortContainer extends BaseRecord {
  title: string;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  recurringEventId: Id | null;
  notes: string | null;
}
