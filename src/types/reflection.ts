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
  whatHelped: string | null;
  nextTime: string | null;
}

export interface WeeklyReflection extends BaseRecord {
  weekId: WeekId;
  mood: Rating | null;
  proudOf: string | null;
  wasHard: string | null;
  nextWeekIdea: string | null;
}
