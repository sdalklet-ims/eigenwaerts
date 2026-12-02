// View-Modelle für den Bereich „Arbeiten“ (Klassenarbeiten). Rein darstellend, per Props gesteuert.
// Keine Persistenz, keine Beispieldaten im Produktcode.

import type { SmileyValue } from '../../onboarding/components/SmileyScale';

/** Selbsteinschätzung wie in der Kennenlernreise: 1 = 😕, 3 = 😐, 5 = 😊. */
export type SelfAssessmentValue = SmileyValue;

export type ExamPackageStatus = 'offen' | 'angefangen' | 'geschafft';

/** Ein frei benennbares Lernpaket innerhalb einer Klassenarbeit. */
export type ExamPackageView = {
  id: string;
  title: string;
  topics: string[];
  /** Geschätzte Dauer in Minuten. null = „Zeit schätzen“. */
  plannedMinutes: number | null;
  status: ExamPackageStatus;
  /** Eingeplanter Zeitpunkt als Text, z. B. „Di 15:00“. */
  scheduledLabel?: string | null;
  /** Letzte eigene Einschätzung, falls vorhanden. */
  selfAssessment?: SelfAssessmentValue | null;
};

/** Eine Klassenarbeit. */
export type ExamView = {
  id: string;
  subject: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". */
  subjectColorVar: string;
  subjectSymbol?: string;
  title: string;
  /** z. B. „Fr, 11. Dez“. */
  dateLabel: string;
  /** null = Uhrzeit unbekannt. Es wird nie eine Uhrzeit erfunden. */
  timeLabel: string | null;
  /** z. B. „in 9 Tagen“. */
  countdownLabel: string;
  topics: string[];
  /** false = Themen sind noch nicht bekannt. */
  topicsKnown: boolean;
  packages: ExamPackageView[];
  /** Sachliche Fortschrittszeile, z. B. „2 von 4 Paketen geschafft“. */
  progressText?: string;
};

/** Formularwerte für die nachträgliche Ergänzung. */
export type ExamEditValues = {
  /** ISO-Datum (JJJJ-MM-TT). */
  date: string;
  /** "HH:MM"; '' = Feld leer (Uhrzeit wird noch eingetragen); null = „Uhrzeit noch nicht bekannt“. */
  time: string | null;
  title: string;
  subject: string;
  topics: string[];
};

/** Eine Antwortmöglichkeit für Rückblick-Fragen. */
export type ReflectionOption = {
  id: string;
  label: string;
  /** Symbol, rein dekorativ. */
  symbol?: string;
};
