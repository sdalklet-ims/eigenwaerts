// Fantasiedaten fuer die Aufgabenverwaltung. Keine echten Personen, Schulen oder Plaene.
import { SCHEMA_VERSIONS, type AssignmentPackage, type WeekIndexFile, type WeekPlanFile, type WeeklyAssignment } from '../../src/types';
import type { FetchLike } from '../../src/features/homework/services';
import type { HomeworkContext } from '../../src/features/homework/logic';

export const T0 = '2026-12-02T10:00:00.000Z';
export const T1 = '2026-12-02T11:00:00.000Z';
export const WEEK = '2026-KW49';
export const MONDAY = '2026-11-30';
export const WEDNESDAY = '2026-12-02';

export function counterIds() {
  let n = 0;
  return (prefix: string) => `${prefix}:test-${++n}`;
}

export function ctx(): HomeworkContext {
  return { clock: () => T1, makeId: counterIds() };
}

export function serviceOptions() {
  return { clock: () => T1, makeId: counterIds(), today: () => WEDNESDAY };
}

export function assignment(id: string, pages: number[], extra: Partial<WeeklyAssignment> = {}): WeeklyAssignment {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.weeklyAssignment,
    createdAt: T0,
    updatedAt: T0,
    source: 'import',
    sourceTaskId: '2026-KW49-MA-01',
    weekId: WEEK,
    revision: 1,
    subject: 'Mathematik',
    material: 'Mathebuch',
    description: 'Seiten bearbeiten',
    pages,
    exercises: [],
    required: true,
    dueDate: null,
    importedAt: T0,
    withdrawn: null,
    ...extra,
  };
}

export function pkgOf(a: WeeklyAssignment, id: string, pages: number[], extra: Partial<AssignmentPackage> = {}): AssignmentPackage {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.assignmentPackage,
    createdAt: T0,
    updatedAt: T0,
    assignmentId: a.id,
    weekId: a.weekId,
    title: null,
    pages,
    plannedMinutes: 30,
    estimatedAt: T0,
    required: a.required,
    status: 'offen',
    order: 0,
    calendarEventId: null,
    completedAt: null,
    ...extra,
  };
}

/** Fake-Server: Pfad (ohne Query) → Inhalt. Protokolliert alle Abrufe. */
export function fakeServer(files: Record<string, unknown>) {
  const calls: { url: string; cache: RequestCache }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, cache: init.cache });
    const path = url.split('?')[0] ?? url;
    if (!(path in files)) return { ok: false, status: 404, text: async () => 'not found' };
    const body = files[path];
    return { ok: true, status: 200, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  };
  return { fetchImpl, calls, files };
}

export const offlineFetch: FetchLike = async () => {
  throw new TypeError('Failed to fetch');
};

export function indexOf(...weeks: { plan: WeekPlanFile; updatedAt?: string }[]): WeekIndexFile {
  return {
    schemaVersion: 1,
    weeks: weeks.map(({ plan, updatedAt }) => ({
      weekId: plan.weekId,
      file: `weeks/${plan.weekId}.json`,
      revision: plan.revision,
      updatedAt: updatedAt ?? '2026-12-01T08:00:00Z',
    })),
  };
}
