// Lokale Daten einer Woche fuer Rueckblick und Wochenbuch. Liest nur aus IndexedDB (lokale
// Schnappschuesse und eigene Datensaetze) – nie aus der online JSON.

import type {
  AssignmentPackage,
  CalendarEvent,
  Exam,
  ExamLearningPackage,
  IsoDate,
  Subject,
  WeekId,
  WeeklyAssignment,
} from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { listDailyReflections } from '../../daily/services/reflection';
import { loadLearningLocations } from '../../daily/services/location';
import { weekRangeOf, type WeekReviewInput } from '../logic';
import { getWeeklyReflection } from './weeklyReflection';

/** Kleine Stores komplett (ein Lesezugriff je Store). */
export interface AllPackageData {
  assignments: WeeklyAssignment[];
  assignmentPackages: AssignmentPackage[];
  examPackages: ExamLearningPackage[];
  exams: Exam[];
  subjects: Subject[];
  calendarEvents: CalendarEvent[];
}

export async function loadAllPackageData(db: EigenwaertsDatabase): Promise<AllPackageData> {
  const [assignments, assignmentPackages, examPackages, exams, subjects, calendarEvents] = await Promise.all([
    db.getAll('assignments'),
    db.getAll('assignmentPackages'),
    db.getAll('examLearningPackages'),
    db.getAll('exams'),
    db.getAll('subjects'),
    db.getAll('calendarEvents'),
  ]);
  return { assignments, assignmentPackages, examPackages, exams, subjects, calendarEvents };
}

/** Eingaben fuer buildWeekReview; null bei ungueltiger WeekId. */
export async function loadWeekReviewInput(
  db: EigenwaertsDatabase,
  weekId: WeekId,
  today: IsoDate,
  all?: AllPackageData,
): Promise<(WeekReviewInput & { all: AllPackageData }) | null> {
  const range = weekRangeOf(weekId);
  if (!range) return null;
  const span = { from: range.monday, to: range.sunday };
  const [data, dailyReflections, weeklyReflection, locations] = await Promise.all([
    all ? Promise.resolve(all) : loadAllPackageData(db),
    listDailyReflections(db, span),
    getWeeklyReflection(db, weekId),
    loadLearningLocations(db, span),
  ]);
  return {
    weekId,
    today,
    assignments: data.assignments,
    assignmentPackages: data.assignmentPackages,
    examPackages: data.examPackages,
    exams: data.exams,
    subjects: data.subjects,
    events: data.calendarEvents.filter((e) => e.date >= range.monday && e.date <= range.sunday),
    allEvents: data.calendarEvents,
    dailyReflections,
    weeklyReflection,
    locations,
    all: data,
  };
}
