// Abfragen ueber Klassenarbeiten (rein). „Heute“ ist immer ein Parameter.
//
// - Ein Datensatz je Exam-ID (Store-Schluessel); wochenuebergreifend, unabhaengig davon,
//   wie viele Wochenplaene die Arbeit nennen.
// - Kommend = Datum ab heute (auch wenn die Arbeit in einer spaeteren Woche liegt: sie ist
//   schon jetzt sichtbar und planbar). Vergangen = Datum vor heute.
// - Reflexion moeglich ab dem Tag der Arbeit; „faellig“ (nur intern, fuer eine freundliche
//   Einladung) = Tag vorbei und noch keine Reflexion. Nie verpflichtend.

import type { Exam, ExamLearningPackage, ExamReflection, Id, IsoDate, TimeOfDay } from '../../../types';
import type { ProgressCounts } from '../../homework/logic';
import { examDayText, examWhenLine, formatExamDate } from './dates';
import { effectiveNotes, effectiveTime, effectiveTimeSource, effectiveTopics, type ExamTimeSource } from './effective';
import { examProgressCounts, examProgressText } from './progress';

export function isActiveExam(exam: Pick<Exam, 'withdrawn'>): boolean {
  return !exam.withdrawn;
}

/** Nach Datum, dann (bekannter) Uhrzeit, dann Titel. Unbekannte Uhrzeit zuletzt im Tag. */
export function compareExams(a: Exam, b: Exam): number {
  const ta = effectiveTime(a) ?? '99:99';
  const tb = effectiveTime(b) ?? '99:99';
  return a.date.localeCompare(b.date) || ta.localeCompare(tb) || a.title.localeCompare(b.title, 'de') || a.id.localeCompare(b.id);
}

export function sortExams(exams: readonly Exam[]): Exam[] {
  return [...exams].sort(compareExams);
}

export interface ExamSplit {
  /** Ab heute, aufsteigend. */
  upcoming: Exam[];
  /** Vor heute, neueste zuerst. */
  past: Exam[];
}

export function splitExams(exams: readonly Exam[], today: IsoDate): ExamSplit {
  const active = sortExams(exams.filter(isActiveExam));
  return {
    upcoming: active.filter((e) => e.date >= today),
    past: active.filter((e) => e.date < today).reverse(),
  };
}

/** Reflexion ist ab dem Tag der Arbeit moeglich (unabhaengig von den Lernpaketen). */
export function isReflectionAvailable(exam: Pick<Exam, 'date'>, today: IsoDate): boolean {
  return exam.date <= today;
}

/** Tag vorbei und noch keine Reflexion → eine freundliche, ueberspringbare Einladung. */
export function isReflectionDue(exam: Pick<Exam, 'id' | 'date' | 'withdrawn'>, today: IsoDate, reflections: readonly Pick<ExamReflection, 'examId'>[]): boolean {
  return isActiveExam(exam) && exam.date < today && !reflections.some((r) => r.examId === exam.id);
}

export type ReflectionState = 'noch-nicht' | 'moeglich' | 'eingeladen' | 'vorhanden';

export function reflectionState(exam: Exam, today: IsoDate, reflections: readonly Pick<ExamReflection, 'examId'>[]): ReflectionState {
  if (reflections.some((r) => r.examId === exam.id)) return 'vorhanden';
  if (!isReflectionAvailable(exam, today)) return 'noch-nicht';
  return exam.date < today ? 'eingeladen' : 'moeglich';
}

/** Einladung zur Reflexion (nie verpflichtend). */
export const REFLECTION_INVITE = {
  text: (title: string) => `Die Arbeit „${title}“ ist vorbei. Magst du kurz zurückschauen?`,
  accept: 'Ja, gern',
  later: 'Später',
} as const;

export interface ExamOverviewItem {
  exam: Exam;
  /** „Fr 11. Dez“ */
  dateText: string;
  /** „in 9 Tagen“, „morgen“, „heute“, „war am Fr 11. Dez“ */
  dayText: string;
  /** „Fr 11. Dez · in 9 Tagen“ */
  whenLine: string;
  /** Wirksame Uhrzeit (Plan vor eigener Angabe), null = unbekannt. */
  time: TimeOfDay | null;
  timeSource: ExamTimeSource | null;
  topics: string[];
  notes: { plan: string | null; own: string | null };
  progress: ProgressCounts;
  /** „2 von 3 Lernpaketen geschafft“ oder null. */
  progressText: string | null;
  reflection: ReflectionState;
}

export function buildExamOverviewItem(
  exam: Exam,
  today: IsoDate,
  packages: readonly ExamLearningPackage[],
  reflections: readonly Pick<ExamReflection, 'examId'>[],
): ExamOverviewItem {
  const progress = examProgressCounts(packages, exam.id);
  const time = effectiveTime(exam);
  return {
    exam,
    dateText: formatExamDate(exam.date),
    dayText: examDayText(exam.date, today),
    whenLine: examWhenLine(exam.date, time, today),
    time,
    timeSource: effectiveTimeSource(exam),
    topics: effectiveTopics(exam),
    notes: effectiveNotes(exam),
    progress,
    progressText: examProgressText(progress),
    reflection: reflectionState(exam, today, reflections),
  };
}

export interface ExamOverview {
  upcoming: ExamOverviewItem[];
  past: ExamOverviewItem[];
  /** Vergangene Arbeiten ohne Reflexion (fuer eine freundliche Einladung). */
  reflectionDueIds: Id[];
}

export function buildExamOverview(
  exams: readonly Exam[],
  today: IsoDate,
  packages: readonly ExamLearningPackage[],
  reflections: readonly Pick<ExamReflection, 'examId'>[],
): ExamOverview {
  const split = splitExams(exams, today);
  const item = (e: Exam) => buildExamOverviewItem(e, today, packages, reflections);
  return {
    upcoming: split.upcoming.map(item),
    past: split.past.map(item),
    reflectionDueIds: split.past.filter((e) => isReflectionDue(e, today, reflections)).map((e) => e.id),
  };
}
