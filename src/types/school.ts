// Schulische Daten: Rohformat der online JSON-Dateien und die daraus
// lokal gespeicherten Datensaetze. Klar getrennt von persoenlichen Daten
// (siehe personal.ts / planning.ts / reflection.ts).

import type { BaseRecord, DataSource, Id, IsoDate, IsoDateTime, TimeOfDay, WeekId } from './common';

// ---------------------------------------------------------------------------
// Rohformat (entspricht schemas/week.schema.json und schemas/index.schema.json)
// ---------------------------------------------------------------------------

export type WeekPlanExercise = string | number;

export interface WeekPlanTask {
  id: string;
  subject: string;
  material: string | null;
  description: string;
  pages: number[];
  exercises: WeekPlanExercise[];
  required: boolean;
  dueDate: IsoDate | null;
}

export interface WeekPlanExam {
  id: string;
  subject: string;
  date: IsoDate;
  /** Unbekannte Uhrzeit ist null – niemals erfinden. */
  time: TimeOfDay | null;
  title: string;
  topics: string[];
  notes: string | null;
}

export type WeekPlanAnnouncement =
  | string
  | { id: string; text: string; title?: string; date?: IsoDate | null };

export interface WeekPlanFile {
  $schema?: string;
  schemaVersion: 1;
  revision: number;
  weekId: WeekId;
  startDate: IsoDate;
  endDate: IsoDate;
  updatedAt?: IsoDateTime;
  tasks: WeekPlanTask[];
  exams: WeekPlanExam[];
  announcements: WeekPlanAnnouncement[];
}

export interface WeekIndexEntry {
  weekId: WeekId;
  /** Pfad relativ zu data/, z.B. "weeks/2026-KW49.json". */
  file: string;
  revision: number;
  updatedAt: IsoDateTime;
}

export interface WeekIndexFile {
  $schema?: string;
  schemaVersion: 1;
  updatedAt?: IsoDateTime;
  weeks: WeekIndexEntry[];
}

// ---------------------------------------------------------------------------
// Lokal gespeicherte schulische Datensaetze
// ---------------------------------------------------------------------------

/**
 * Unveraenderlicher Schnappschuss einer importierten Wochenplan-Datei.
 * Jede Revision wird einzeln aufbewahrt, damit vergangene Wochen auch ohne
 * die online JSON vollstaendig funktionieren. id = `${weekId}@r${revision}`.
 */
export interface WeekSnapshot extends BaseRecord {
  weekId: WeekId;
  revision: number;
  /** schemaVersion der importierten Datei. */
  sourceSchemaVersion: number;
  startDate: IsoDate;
  endDate: IsoDate;
  importedAt: IsoDateTime;
  data: WeekPlanFile;
}

/** Vermerk, dass eine Aufgabe/Pruefung in einer spaeteren Revision entfallen ist (bestaetigt). */
export interface WithdrawnInfo {
  weekId: WeekId;
  revision: number;
  at: IsoDateTime;
}

/**
 * Schulische Aufgabe. Bleibt dauerhaft erhalten; Pakete verweisen per
 * assignmentId darauf. Importierte Aufgaben haben die id `${weekId}:${taskId}`,
 * manuelle die id `manuell:<zufall>`.
 */
export interface WeeklyAssignment extends BaseRecord {
  source: DataSource;
  /** Original-ID aus dem Wochenplan (null bei manuell angelegten Aufgaben). */
  sourceTaskId: string | null;
  weekId: WeekId;
  /** Revision des Wochenplans, aus der der aktuelle Inhalt stammt (manuell: 0). */
  revision: number;
  subject: string;
  material: string | null;
  description: string;
  pages: number[];
  exercises: WeekPlanExercise[];
  required: boolean;
  dueDate: IsoDate | null;
  importedAt: IsoDateTime | null;
  withdrawn: WithdrawnInfo | null;
}

/**
 * Klassenarbeit/Pruefung. Die id ist die Exam-ID aus dem Wochenplan und
 * wochenuebergreifend eindeutig: taucht dieselbe Pruefung in mehreren Wochen
 * auf, gibt es genau einen Datensatz (weekIds listet alle Wochen).
 */
export interface Exam extends BaseRecord {
  source: DataSource;
  /** Woche, deren Plan den aktuellen Inhalt geliefert hat. */
  weekId: WeekId;
  /** Revision dieses Plans (manuell: 0). */
  revision: number;
  /** Woche, in der die Pruefung zuerst auftauchte. */
  firstWeekId: WeekId;
  /** Alle Wochen, deren Plan diese Pruefung (aktuell) auffuehrt. */
  weekIds: WeekId[];
  subject: string;
  date: IsoDate;
  time: TimeOfDay | null;
  title: string;
  topics: string[];
  notes: string | null;
  importedAt: IsoDateTime | null;
  withdrawn: WithdrawnInfo | null;
  /**
   * Lokale Ergaenzungen des Kindes (Phase 5, additiv, optional; fehlt bei aelteren Daten).
   * Nur bei importierten Pruefungen sinnvoll: der Import-Inhalt (time/topics/notes) bleibt
   * unveraendert, Revisionen und Konfliktentscheidungen uebernehmen dieses Feld immer.
   * Manuelle Pruefungen werden direkt bearbeitet.
   */
  local?: ExamLocalAdditions | null;
}

/** Was das Kind zu einer importierten Klassenarbeit selbst ergaenzt hat. */
export interface ExamLocalAdditions {
  /** Selbst eingetragene Uhrzeit (gilt nur, solange der Plan keine nennt). null = keine. */
  time: TimeOfDay | null;
  /** Zusaetzliche Themen (die Themen aus dem Plan bleiben unveraendert). */
  topics: string[];
  /** Eigener Hinweis (die Notiz aus dem Plan bleibt unveraendert). */
  notes: string | null;
  updatedAt: IsoDateTime;
}

export type ImportConflictStatus = 'offen' | 'uebernommen' | 'beibehalten' | 'ueberholt';

interface ImportConflictBase extends BaseRecord {
  /** Woche und Revision des Plans, der den Konflikt ausgeloest hat. */
  weekId: WeekId;
  revision: number;
  /** ID der betroffenen Aufgabe bzw. Pruefung. */
  targetId: Id;
  status: ImportConflictStatus;
  resolvedAt: IsoDateTime | null;
  /** Verstaendliche Beschreibung auf Deutsch. */
  message: string;
  /** Pakete, die auf das Ziel verweisen (werden nie automatisch geaendert). */
  affectedPackageIds: Id[];
  /** true, wenn mindestens ein Paket eingeplant, angefangen oder geschafft ist. */
  hasProgress: boolean;
}

export type ImportConflict =
  | (ImportConflictBase & {
      kind: 'aufgabe-geaendert';
      changedFields: string[];
      current: WeeklyAssignment;
      incoming: WeeklyAssignment;
    })
  | (ImportConflictBase & { kind: 'aufgabe-entfernt'; current: WeeklyAssignment })
  | (ImportConflictBase & {
      kind: 'pruefung-geaendert';
      changedFields: string[];
      current: Exam;
      incoming: Exam;
    })
  | (ImportConflictBase & { kind: 'pruefung-entfernt'; current: Exam });

export type ImportConflictKind = ImportConflict['kind'];
