// Struktur der IndexedDB "eigenwaerts": Object Stores, Schluessel und Indizes.

import type { DBSchema, StoreNames } from 'idb';
import type {
  AppSettings,
  AssignmentPackage,
  CalendarEvent,
  DailyReflection,
  Exam,
  ExamLearningPackage,
  ExamReflection,
  HortContainer,
  ImportConflict,
  LearningProfileSnapshot,
  PersonalInsight,
  RecurringEvent,
  SchemaEntity,
  Subject,
  UserProfile,
  WeekSnapshot,
  WeeklyAssignment,
  WeeklyReflection,
} from '../types';

export const DB_NAME = 'eigenwaerts';

export interface EigenwaertsDB extends DBSchema {
  // --- Schulische Daten (Import bzw. von Hand eingetragen) ---
  weekSnapshots: { key: string; value: WeekSnapshot; indexes: { byWeek: string } };
  assignments: { key: string; value: WeeklyAssignment; indexes: { byWeek: string } };
  /** byWeek ist multiEntry ueber Exam.weekIds. */
  exams: { key: string; value: Exam; indexes: { byWeek: string; byDate: string } };
  importConflicts: {
    key: string;
    value: ImportConflict;
    indexes: { byWeek: string; byTarget: string; byStatus: string };
  };
  // --- Persoenliche Daten ---
  profile: { key: string; value: UserProfile };
  settings: { key: string; value: AppSettings };
  learningProfiles: { key: string; value: LearningProfileSnapshot; indexes: { byDate: string } };
  subjects: { key: string; value: Subject };
  recurringEvents: { key: string; value: RecurringEvent };
  calendarEvents: {
    key: string;
    value: CalendarEvent;
    indexes: { byDate: string; byRecurringEvent: string };
  };
  hortContainers: { key: string; value: HortContainer; indexes: { byDate: string } };
  assignmentPackages: {
    key: string;
    value: AssignmentPackage;
    indexes: { byAssignment: string; byWeek: string };
  };
  examLearningPackages: { key: string; value: ExamLearningPackage; indexes: { byExam: string } };
  dailyReflections: { key: string; value: DailyReflection; indexes: { byDate: string } };
  examReflections: { key: string; value: ExamReflection; indexes: { byExam: string } };
  weeklyReflections: { key: string; value: WeeklyReflection; indexes: { byWeek: string } };
  insights: { key: string; value: PersonalInsight; indexes: { byStatus: string } };
}

export type StoreName = StoreNames<EigenwaertsDB>;

/** Schulische Daten – werden nur ueber den Import bzw. als manuelle Eintraege geschrieben. */
export const SCHOOL_STORES = ['weekSnapshots', 'assignments', 'exams', 'importConflicts'] as const satisfies readonly StoreName[];

/** Persoenliche Daten des Kindes – ein Import fasst diese nie an. */
export const PERSONAL_STORES = [
  'profile',
  'settings',
  'learningProfiles',
  'subjects',
  'recurringEvents',
  'calendarEvents',
  'hortContainers',
  'assignmentPackages',
  'examLearningPackages',
  'dailyReflections',
  'examReflections',
  'weeklyReflections',
  'insights',
] as const satisfies readonly StoreName[];

export const STORE_NAMES: readonly StoreName[] = [...SCHOOL_STORES, ...PERSONAL_STORES];

/** Welche Datenstruktur (fuer schemaVersion) in welchem Store liegt. */
export const STORE_ENTITY: Readonly<Record<StoreName, SchemaEntity>> = {
  weekSnapshots: 'weekSnapshot',
  assignments: 'weeklyAssignment',
  exams: 'exam',
  importConflicts: 'importConflict',
  profile: 'userProfile',
  settings: 'appSettings',
  learningProfiles: 'learningProfileSnapshot',
  subjects: 'subject',
  recurringEvents: 'recurringEvent',
  calendarEvents: 'calendarEvent',
  hortContainers: 'hortContainer',
  assignmentPackages: 'assignmentPackage',
  examLearningPackages: 'examLearningPackage',
  dailyReflections: 'dailyReflection',
  examReflections: 'examReflection',
  weeklyReflections: 'weeklyReflection',
  insights: 'personalInsight',
};
