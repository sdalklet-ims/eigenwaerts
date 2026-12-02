// Gemeinsame Grundtypen aller gespeicherten Datenstrukturen.

/** Stabile String-ID (nie Zahl, nie zufaellig neu vergeben fuer importierte Daten). */
export type Id = string;
/** Kalenderdatum im Format JJJJ-MM-TT. */
export type IsoDate = string;
/** Zeitstempel nach ISO 8601, z.B. 2026-12-02T14:30:00.000Z. */
export type IsoDateTime = string;
/** Uhrzeit im 24-Stunden-Format HH:MM. */
export type TimeOfDay = string;
/** Kalenderwoche, z.B. "2026-KW49" (ISO-Woche). */
export type WeekId = string;
/** ISO-Wochentag: 1 = Montag … 7 = Sonntag. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Herkunft schulischer Daten: aus dem Wochenplan-JSON oder lokal von Hand angelegt. */
export type DataSource = 'import' | 'manual';

/** Gemeinsame Felder jedes gespeicherten Datensatzes. */
export interface BaseRecord {
  id: Id;
  /** Version der Datenstruktur dieses Datensatzes (siehe SCHEMA_VERSIONS). */
  schemaVersion: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/** Aktuelle Strukturversion je Datenstruktur. Bei Aenderung: Migration ergaenzen. */
export const SCHEMA_VERSIONS = {
  userProfile: 1,
  learningProfileSnapshot: 1,
  subject: 1,
  recurringEvent: 1,
  calendarEvent: 1,
  hortContainer: 1,
  weekSnapshot: 1,
  weeklyAssignment: 1,
  exam: 1,
  importConflict: 1,
  assignmentPackage: 1,
  examLearningPackage: 1,
  dailyReflection: 1,
  examReflection: 1,
  weeklyReflection: 1,
  personalInsight: 1,
  appSettings: 1,
} as const;

export type SchemaEntity = keyof typeof SCHEMA_VERSIONS;

/** Bearbeitungsstand eines Pakets. */
export type PackageStatus = 'offen' | 'angefangen' | 'geschafft';

/** Skala fuer Selbsteinschaetzungen (1 = gar nicht … 5 = sehr). */
export type Rating = 1 | 2 | 3 | 4 | 5;
