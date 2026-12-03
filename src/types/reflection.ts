// Reflexionen des Kindes. Keine Noten, keine Bewertung – nur eigene Angaben.

import type { PackageRef } from './calendar';
import type { BaseRecord, Id, IsoDate, Rating, WeekId } from './common';

export interface DailyReflection extends BaseRecord {
  date: IsoDate;
  /** Emoji-Auswahl, null = nicht angegeben. (Aelteres Feld; Phase 6 schreibt satisfaction.) */
  mood: Rating | null;
  wentWell: string | null;
  wasHard: string | null;
  helpedMe: string | null;
  /** Pakete, ueber die das Kind nachgedacht hat. */
  packageIds: Id[];
  // --- Phase 6, additiv und optional (fehlen bei aelteren Daten; null/leer = nicht angegeben) ---
  /** „Wie zufrieden bist du mit deinem Tag?“ (😕 1, 😐 3, 😊 5) */
  satisfaction?: Rating | null;
  /** „Wie schwer waren die Aufgaben heute?“ */
  difficulty?: DailyDifficulty | null;
  /** „Hat dein Plan heute geklappt?“ */
  planWorked?: DailyPlanWorked | null;
  /** „Hast du heute Hilfe gebraucht?“ (freiwillig; Hilfe holen ist nie negativ) */
  helpNeeded?: DailyHelpNeeded | null;
  /** „Was hat dir heute geholfen?“ (Mehrfachauswahl) */
  helpedOptions?: DailyHelpedOption[];
  /** Freitext zu „Etwas anderes“ bei helpedOptions. */
  helpedOtherText?: string | null;
  /** „Wo hast du heute gelernt?“ (wird nur gelegentlich gefragt) */
  location?: DailyLocation | null;
  /** Tatsaechliche Arbeitszeit des Tages in Minuten (freiwillig, ungefaehr, keine Stoppuhr). */
  workedMinutes?: number | null;
  /** Freiwillig: tatsaechliche Minuten je Paket an diesem Tag (gehoert zur Reflexion, nicht zum Paket). */
  packageMinutes?: DailyPackageMinutes[];
  /** „Möchtest du morgen etwas anders machen?“ (Einzelauswahl) */
  tomorrowDifferent?: DailyTomorrowOption | null;
  /** Freitext zu „Etwas anderes“ bei tomorrowDifferent. */
  tomorrowOtherText?: string | null;
}

export type DailyDifficulty = 'leicht' | 'mittel' | 'schwierig';
export type DailyPlanWorked = 'nicht-so-gut' | 'teilweise' | 'gut';
export type DailyHelpNeeded = 'viel' | 'etwas' | 'keine';
export type DailyHelpedOption =
  | 'pause'
  | 'mama-papa'
  | 'ruhe'
  | 'mein-plan'
  | 'kleine-aufgaben'
  | 'bewegung'
  | 'nachfragen'
  | 'selbst-ausprobieren'
  | 'etwas-anderes'
  | 'weiss-nicht';
export type DailyLocation = 'hort' | 'zuhause' | 'beides' | 'weiss-nicht';
export type DailyTomorrowOption =
  | 'frueher-anfangen'
  | 'mehr-pausen'
  | 'kleinere-pakete'
  | 'ruhiger-ort'
  | 'frueher-fragen'
  | 'genauso'
  | 'etwas-anderes'
  | 'weiss-nicht';

/** Tatsaechliche Minuten fuer ein Paket an einem Tag (eigene Angabe des Kindes). */
export interface DailyPackageMinutes {
  ref: PackageRef;
  minutes: number;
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
  /** Aelteres Feld; Phase 7 schreibt satisfaction (mood bleibt Rueckfall). */
  mood: Rating | null;
  proudOf: string | null;
  wasHard: string | null;
  nextWeekIdea: string | null;
  // --- Phase 7, additiv und optional (fehlen bei aelteren Daten; null/leer = nicht angegeben) ---
  /** „Wie zufrieden bist du mit deinem Wochenplan?“ (😕 1, 😐 3, 😊 5) */
  satisfaction?: Rating | null;
  /** „Hattest du genug Zeit zum Spielen und Ausruhen?“ (😕 1, 😐 3, 😊 5) */
  freeTime?: Rating | null;
  /** „Wie hat das Aufteilen deiner Aufgaben funktioniert?“ (😕 1, 😐 3, 😊 5) */
  splitting?: Rating | null;
  /** „Was möchtest du nächste Woche anders machen?“ (Mehrfachauswahl; genauso/weiss-nicht nur allein) */
  nextWeekOptions?: WeeklyNextWeekOption[];
  /** Eigene Antwort zu „nächste Woche“ (freiwillig). */
  nextWeekOwn?: string | null;
  /**
   * Ideen fuer naechste Woche bei der naechsten Wochenplanung wieder zeigen?
   * fehlt/null = ja (Standard); false = das Kind moechte sie nicht wieder sehen.
   */
  showInPlanning?: boolean | null;
}

export type WeeklyNextWeekOption =
  | 'besser-verteilen'
  | 'mehr-im-hort'
  | 'mehr-zeit-einplanen'
  | 'kleinere-pakete'
  | 'mehr-freie-zeit'
  | 'genauso'
  | 'weiss-nicht';
