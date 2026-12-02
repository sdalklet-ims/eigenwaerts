// Reflexionen des Kindes. Keine Noten, keine Bewertung – nur eigene Angaben.

import type { BaseRecord, Id, IsoDate, Rating, WeekId } from './common';

export interface DailyReflection extends BaseRecord {
  date: IsoDate;
  /** Emoji-Auswahl, null = nicht angegeben. */
  mood: Rating | null;
  wentWell: string | null;
  wasHard: string | null;
  helpedMe: string | null;
  /** Pakete, ueber die das Kind nachgedacht hat. */
  packageIds: Id[];
}

export interface ExamReflection extends BaseRecord {
  examId: Id;
  date: IsoDate;
  /** Wie vorbereitet fuehlte ich mich? null = nicht angegeben. */
  feltPrepared: Rating | null;
  /** Freier Text (aelteres Feld; Phase 5 nutzt zusaetzlich helpedOptions). */
  whatHelped: string | null;
  /** Freier Text (aelteres Feld; Phase 5 nutzt zusaetzlich nextTimeChoice). */
  nextTime: string | null;
  // --- Phase 5, additiv und optional (fehlen bei aelteren Daten; null/leer = nicht angegeben) ---
  /** „Kam vor, was du geübt hast?“ */
  practicedCameUp?: ThreeStepAnswer | null;
  /** „Hat dir dein Lernplan geholfen?“ */
  planHelped?: ThreeStepAnswer | null;
  /** „Wie hast du dich während der Arbeit gefühlt?“ (😕 1, 😐 3, 😊 5) */
  feltDuring?: Rating | null;
  /** „Was hat bei der Vorbereitung geholfen?“ (Mehrfachauswahl) */
  helpedOptions?: ExamHelpedOption[];
  /** Freitext zu „Etwas anderes“. */
  helpedOtherText?: string | null;
  /** „Was möchtest du beim nächsten Mal anders machen?“ (Einzelauswahl) */
  nextTimeChoice?: ExamNextTimeOption | null;
}

/** Drei Stufen ohne Wertung: ja / teilweise / nein. */
export type ThreeStepAnswer = 'ja' | 'teilweise' | 'nein';

export type ExamHelpedOption =
  | 'lernplan'
  | 'kleine-pakete'
  | 'wiederholen'
  | 'gemeinsam'
  | 'uebungsaufgaben'
  | 'pausen'
  | 'anderes';

export type ExamNextTimeOption =
  | 'frueher-anfangen'
  | 'oefter-kurz'
  | 'mehr-alleine'
  | 'mehr-nachfragen'
  | 'genauso'
  | 'weiss-nicht';

export interface WeeklyReflection extends BaseRecord {
  weekId: WeekId;
  mood: Rating | null;
  proudOf: string | null;
  wasHard: string | null;
  nextWeekIdea: string | null;
}
