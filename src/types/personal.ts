// Persoenliche Daten: Profil, Faecher, Einstellungen, Selbsteinschaetzungen,
// Entdeckungen. Bleiben ausschliesslich lokal.

import type { BaseRecord, Id, IsoDate, IsoDateTime, Rating, TimeOfDay } from './common';

/** Feste ID der Einzel-Datensaetze. */
export const USER_PROFILE_ID = 'profil';
export const APP_SETTINGS_ID = 'einstellungen';

export interface UserProfile extends BaseRecord {
  /** Vorname oder Spitzname (nur lokal). */
  firstName: string;
  /** Klassenstufe, null = nicht angegeben. */
  grade: number | null;
  /** Name eines mitgelieferten Avatars (keine Fotos). */
  avatar: string | null;
  interests: string[];
  onboardingCompletedAt: IsoDateTime | null;
}

export type SelfAssessmentDimension =
  | 'anfangen'
  | 'dranbleiben'
  | 'zeit-einschaetzen'
  | 'ordnung'
  | 'hilfe-holen'
  | 'pausen';

export interface SelfAssessment {
  dimension: SelfAssessmentDimension;
  value: Rating;
}

export interface SubjectAssessment {
  subjectId: Id;
  value: Rating;
}

/** Selbsteinschaetzung zu einem Zeitpunkt (Verlauf ueber mehrere Schnappschuesse). */
export interface LearningProfileSnapshot extends BaseRecord {
  date: IsoDate;
  assessments: SelfAssessment[];
  subjectAssessments: SubjectAssessment[];
  note: string | null;
}

export interface Subject extends BaseRecord {
  name: string;
  shortName: string | null;
  /** Name eines Farb-Tokens aus dem Designsystem. */
  color: string;
  icon: string | null;
  /** Schreibweisen im Wochenplan, die diesem Fach zugeordnet werden (z.B. "Mathematik"). */
  importNames: string[];
  archived: boolean;
}

export type InsightStatus = 'vorgeschlagen' | 'bestaetigt' | 'geaendert' | 'abgelehnt';

export type InsightSource =
  | { type: 'dailyReflection'; id: Id }
  | { type: 'examReflection'; id: Id }
  | { type: 'weeklyReflection'; id: Id }
  | { type: 'selbst' };

/** "Meine Entdeckungen": regelbasiert aus echten Angaben, vom Kind bestaetigt/geaendert/abgelehnt. */
export interface PersonalInsight extends BaseRecord {
  text: string;
  /** Regel, die den Vorschlag erzeugt hat (null bei selbst formulierten). */
  ruleId: string | null;
  sources: InsightSource[];
  status: InsightStatus;
  decidedAt: IsoDateTime | null;
}

export interface AppSettings extends BaseRecord {
  /** Basis-URL der Wochenplan-Daten, relativ zur App (Standard "data/"). */
  dataBaseUrl: string;
  dayStart: TimeOfDay;
  dayEnd: TimeOfDay;
  /** Vorgabe fuer neue Pakete (Vielfaches von 15). */
  defaultPackageMinutes: number;
  reducedMotion: boolean;
  lastIndexCheckAt: IsoDateTime | null;
  lastBackupAt: IsoDateTime | null;
}
