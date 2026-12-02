// Gemeinsame Test-Hilfen. Alle Daten sind frei erfunden.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import kw49r1 from './fixtures/week-2026-KW49.r1.json';
import kw49r2 from './fixtures/week-2026-KW49.r2.json';
import kw50r1 from './fixtures/week-2026-KW50.r1.json';
import { openDatabase, type OpenOptions } from '../src/storage';
import {
  SCHEMA_VERSIONS,
  type AssignmentPackage,
  type ExamLearningPackage,
  type PackageStatus,
  type WeekPlanFile,
} from '../src/types';

export const NOW = '2026-12-02T10:00:00.000Z';
export const LATER = '2026-12-03T10:00:00.000Z';

/** Frische, leere IndexedDB fuer jeden Test. */
export function resetIndexedDb(): void {
  globalThis.indexedDB = new IDBFactory();
}

export async function freshDb(options?: OpenOptions) {
  resetIndexedDb();
  return openDatabase(options);
}

/** Tiefe Kopie einer Fixture (damit Tests sie gefahrlos veraendern koennen). */
export function clone<T>(value: T): T {
  return structuredClone(value);
}

export const plans = {
  kw49r1: () => clone(kw49r1) as WeekPlanFile,
  kw49r2: () => clone(kw49r2) as WeekPlanFile,
  kw50r1: () => clone(kw50r1) as WeekPlanFile,
};

export function makePackage(
  id: string,
  assignmentId: string,
  weekId: string,
  pages: number[],
  status: PackageStatus = 'offen',
  calendarEventId: string | null = null,
): AssignmentPackage {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.assignmentPackage,
    createdAt: NOW,
    updatedAt: NOW,
    assignmentId,
    weekId,
    title: null,
    pages,
    plannedMinutes: 15 * pages.length,
    required: true,
    status,
    order: 0,
    calendarEventId,
    completedAt: status === 'geschafft' ? NOW : null,
  };
}

export function makeExamPackage(id: string, examId: string, status: PackageStatus = 'offen'): ExamLearningPackage {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.examLearningPackage,
    createdAt: NOW,
    updatedAt: NOW,
    examId,
    title: 'Einmaleins üben',
    topics: ['Einmaleins'],
    plannedMinutes: 30,
    status,
    order: 0,
    calendarEventId: null,
    completedAt: null,
  };
}
