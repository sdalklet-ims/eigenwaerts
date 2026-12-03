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
  /** Name eines mitgelieferten Avatars (z.B. "fuchs"). */
  avatar: string | null;
  interests: string[];
  onboardingCompletedAt: IsoDateTime | null;
  /** Alter in Jahren (Phase 4, optional/additiv: fehlt bei aelteren Daten = nicht angegeben). */
  age?: number | null;
  /**
   * Eigenes Profilbild als verkleinerte Data-URL (image/jpeg|png|webp, hoechstens
   * AVATAR_IMAGE_MAX_LENGTH Zeichen). Nur lokal; das einzige Bild, das die lokale
   * Datensicherung mitnimmt (siehe docs/entscheidungen.md, Phase 4). Optional/additiv.
   */
  avatarImage?: string | null;
}

/** Erlaubte Bildformate des eigenen Profilbilds. */
export const AVATAR_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Hoechstlaenge der Profilbild-Data-URL in Zeichen (~150 KB). */
export const AVATAR_IMAGE_MAX_LENGTH = 150_000;

export type SelfAssessmentDimension =
  | 'anfangen'
  | 'dranbleiben'
  | 'zeit-einschaetzen'
  | 'ordnung'
  | 'hilfe-holen'
  | 'pausen'
  // Phase 4 (additiv): Fragen aus dem Onboarding „Wie ich lerne“
  | 'hausaufgaben-gern'
  | 'alleine-arbeiten'
  | 'einteilen';

/** Alle Dimensionen in fester Reihenfolge (zur Validierung gespeicherter/importierter Daten). */
export const SELF_ASSESSMENT_DIMENSIONS: readonly SelfAssessmentDimension[] = [
  'anfangen',
  'dranbleiben',
  'zeit-einschaetzen',
  'ordnung',
  'hilfe-holen',
  'pausen',
  'hausaufgaben-gern',
  'alleine-arbeiten',
  'einteilen',
];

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
  /**
   * Lieblingsfarbe als Token-Name einer Pastellfarbe (z.B. "--color-sage"), wird fuer
   * --accent genutzt. Optional/additiv: fehlt/null = Standard (Salbeigruen).
   */
  accentColor?: string | null;
  /** Zwischenstand des Onboardings (optional/additiv), null/fehlt = kein Entwurf. */
  onboardingDraft?: OnboardingDraft | null;
  /**
   * Phase 6 (optional/additiv): Tag, an dem das Kind das Angebot zur Tagesreflexion mit
   * „Nicht jetzt“ zurueckgestellt hat. An diesem Tag wird es nicht erneut angeboten
   * (manuell bleibt die Reflexion moeglich). fehlt/null = nie zurueckgestellt.
   */
  dailyReflectionDismissedOn?: IsoDate | null;
  /**
   * Phase 7 (optional/additiv): Merkzettel je Entdeckungs-Regel, damit Vorschlaege nur
   * gelegentlich kommen und eine abgelehnte oder geloeschte Regel nicht sofort erneut
   * vorgeschlagen wird. Enthaelt nur Regel-ID und Zeitpunkte, keinen Text.
   */
  insightRuleMemos?: InsightRuleMemo[];
  /**
   * Phase 7 (optional/additiv): Tag, an dem das Kind die erneuten Lernprofil-Fragen mit
   * „Später“ zurueckgestellt hat. fehlt/null = nie zurueckgestellt.
   */
  learningCheckInPostponedOn?: IsoDate | null;
}

/** Merkzettel einer Entdeckungs-Regel (siehe AppSettings.insightRuleMemos). */
export interface InsightRuleMemo {
  ruleId: string;
  /** Zeitpunkt des letzten Vorschlags dieser Regel. */
  lastSuggestedAt: IsoDateTime;
  /** Zeitpunkt, an dem das Kind den Vorschlag abgelehnt oder die Entdeckung geloescht hat. */
  closedAt: IsoDateTime | null;
}

/** Schritte des Onboardings in fester Reihenfolge. */
export type OnboardingStepId = 'kennenlernen' | 'interessen' | 'faecher' | 'lernen' | 'gestaltung';

/** Ein im Onboarding gewaehltes Fach (Vorschlag, eigenes oder schon vorhandenes). */
export interface OnboardingSubjectChoice {
  /** Stabiler Schluessel im Entwurf, z.B. "mathe" oder "eigen:schach". */
  key: string;
  /** Anzeigename, z.B. "Mathe". */
  name: string;
  /** Schreibweisen im Wochenplan, die zu diesem Fach gehoeren (z.B. "Mathematik"). */
  importNames: string[];
  shortName: string | null;
  /** Selbst ergaenzt (kein Vorschlag). */
  custom: boolean;
  /** Smiley-Antwort als Rating (1 / 3 / 5), null = nicht beantwortet. */
  rating: Rating | null;
  /** Gewaehlte Fachfarbe (Token-Name), null = automatisch. */
  color: string | null;
}

/** Zwischenstand des Onboardings – wird nach jeder Aenderung lokal gespeichert. */
export interface OnboardingDraft {
  version: 1;
  stepId: OnboardingStepId;
  /** Alle Schritte durchlaufen, Abschluss steht aus. */
  readyToComplete: boolean;
  skippedSteps: OnboardingStepId[];
  firstName: string;
  age: number | null;
  grade: number | null;
  interests: string[];
  subjects: OnboardingSubjectChoice[];
  /** Nur beantwortete Lernfragen. */
  learning: SelfAssessment[];
  accentColor: string | null;
  avatar: string | null;
  avatarImage: string | null;
  updatedAt: IsoDateTime | null;
}
