// Typisierte Zugriffsfunktionen auf die Object Stores.
// Schulische Importdaten haben bewusst kein freies put/delete: sie aendern sich nur
// ueber importWeekPlan/resolveImportConflict; manuelle Eintraege sind frei bearbeitbar.

import type { StoreKey, StoreValue } from 'idb';
import {
  APP_SETTINGS_ID,
  USER_PROFILE_ID,
  type AppSettings,
  type Exam,
  type Id,
  type ImportConflict,
  type IsoDate,
  type UserProfile,
  type WeekId,
  type WeekSnapshot,
  type WeeklyAssignment,
} from '../types';
import type { EigenwaertsDatabase } from './db';
import type { EigenwaertsDB, StoreName } from './schema';

type Value<S extends StoreName> = StoreValue<EigenwaertsDB, S>;
type Key<S extends StoreName> = StoreKey<EigenwaertsDB, S>;

export interface CrudRepository<S extends StoreName> {
  get(id: Id): Promise<Value<S> | undefined>;
  put(value: Value<S>): Promise<void>;
  delete(id: Id): Promise<void>;
  list(): Promise<Value<S>[]>;
  count(): Promise<number>;
}

export function crudRepository<S extends StoreName>(db: EigenwaertsDatabase, store: S): CrudRepository<S> {
  return {
    get: (id) => db.get(store, id as Key<S>),
    put: async (value) => {
      await db.put(store, value);
    },
    delete: (id) => db.delete(store, id as Key<S>),
    list: () => db.getAll(store),
    count: () => db.count(store),
  };
}

export type WriteResult = { ok: true } | { ok: false; message: string };

const IMPORT_PROTECTED: WriteResult = {
  ok: false,
  message: 'Importierte Einträge aus dem Wochenplan werden nicht direkt geändert oder gelöscht.',
};

/** Alle Repositories fuer eine geoeffnete Datenbank. */
export function createRepositories(db: EigenwaertsDatabase) {
  const byDate = <S extends 'calendarEvents' | 'hortContainers' | 'dailyReflections' | 'learningProfiles' | 'exams'>(
    store: S,
    from: IsoDate,
    to: IsoDate,
  ) => db.getAllFromIndex(store, 'byDate', IDBKeyRange.bound(from, to)) as Promise<Value<S>[]>;

  return {
    // ----------------------------------------------------------- schulisch
    weekSnapshots: {
      get: (id: Id) => db.get('weekSnapshots', id),
      list: () => db.getAll('weekSnapshots'),
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('weekSnapshots', 'byWeek', weekId),
      /** Neueste importierte Revision einer Woche (offline verfuegbar). */
      async getLatest(weekId: WeekId): Promise<WeekSnapshot | undefined> {
        const all = await db.getAllFromIndex('weekSnapshots', 'byWeek', weekId);
        return all.sort((a, b) => b.revision - a.revision)[0];
      },
      /** Alle Wochen, fuer die ein Schnappschuss vorliegt (aufsteigend). */
      async listWeekIds(): Promise<WeekId[]> {
        const all = await db.getAll('weekSnapshots');
        return [...new Set(all.map((w) => w.weekId))].sort();
      },
    },
    assignments: {
      get: (id: Id) => db.get('assignments', id),
      list: () => db.getAll('assignments'),
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('assignments', 'byWeek', weekId),
      /** Speichert eine von Hand angelegte Aufgabe. Importierte werden abgewiesen. */
      async putManual(value: WeeklyAssignment): Promise<WriteResult> {
        if (value.source !== 'manual') return IMPORT_PROTECTED;
        const existing = await db.get('assignments', value.id);
        if (existing && existing.source !== 'manual') return IMPORT_PROTECTED;
        await db.put('assignments', value);
        return { ok: true };
      },
      async deleteManual(id: Id): Promise<WriteResult> {
        const existing = await db.get('assignments', id);
        if (!existing) return { ok: true };
        if (existing.source !== 'manual') return IMPORT_PROTECTED;
        await db.delete('assignments', id);
        return { ok: true };
      },
    },
    exams: {
      get: (id: Id) => db.get('exams', id),
      list: () => db.getAll('exams'),
      /** Pruefungen, die im Plan dieser Woche aufgefuehrt sind. */
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('exams', 'byWeek', weekId),
      listByDateRange: (from: IsoDate, to: IsoDate) => byDate('exams', from, to),
      async putManual(value: Exam): Promise<WriteResult> {
        if (value.source !== 'manual') return IMPORT_PROTECTED;
        const existing = await db.get('exams', value.id);
        if (existing && existing.source !== 'manual') return IMPORT_PROTECTED;
        await db.put('exams', value);
        return { ok: true };
      },
      async deleteManual(id: Id): Promise<WriteResult> {
        const existing = await db.get('exams', id);
        if (!existing) return { ok: true };
        if (existing.source !== 'manual') return IMPORT_PROTECTED;
        await db.delete('exams', id);
        return { ok: true };
      },
    },
    importConflicts: {
      get: (id: Id) => db.get('importConflicts', id),
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('importConflicts', 'byWeek', weekId),
      async listOpen(weekId?: WeekId): Promise<ImportConflict[]> {
        const open = await db.getAllFromIndex('importConflicts', 'byStatus', 'offen');
        return weekId ? open.filter((c) => c.weekId === weekId) : open;
      },
    },

    // --------------------------------------------------------- persoenlich
    profile: {
      get: (): Promise<UserProfile | undefined> => db.get('profile', USER_PROFILE_ID),
      put: async (value: UserProfile) => {
        await db.put('profile', { ...value, id: USER_PROFILE_ID });
      },
    },
    settings: {
      get: (): Promise<AppSettings | undefined> => db.get('settings', APP_SETTINGS_ID),
      put: async (value: AppSettings) => {
        await db.put('settings', { ...value, id: APP_SETTINGS_ID });
      },
    },
    learningProfiles: {
      ...crudRepository(db, 'learningProfiles'),
      listByDateRange: (from: IsoDate, to: IsoDate) => byDate('learningProfiles', from, to),
    },
    subjects: crudRepository(db, 'subjects'),
    recurringEvents: crudRepository(db, 'recurringEvents'),
    calendarEvents: {
      ...crudRepository(db, 'calendarEvents'),
      listByDateRange: (from: IsoDate, to: IsoDate) => byDate('calendarEvents', from, to),
      listByRecurringEvent: (recurringEventId: Id) =>
        db.getAllFromIndex('calendarEvents', 'byRecurringEvent', recurringEventId),
    },
    hortContainers: {
      ...crudRepository(db, 'hortContainers'),
      listByDateRange: (from: IsoDate, to: IsoDate) => byDate('hortContainers', from, to),
    },
    assignmentPackages: {
      ...crudRepository(db, 'assignmentPackages'),
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('assignmentPackages', 'byWeek', weekId),
      listByAssignment: (assignmentId: Id) => db.getAllFromIndex('assignmentPackages', 'byAssignment', assignmentId),
    },
    examLearningPackages: {
      ...crudRepository(db, 'examLearningPackages'),
      listByExam: (examId: Id) => db.getAllFromIndex('examLearningPackages', 'byExam', examId),
    },
    dailyReflections: {
      ...crudRepository(db, 'dailyReflections'),
      listByDateRange: (from: IsoDate, to: IsoDate) => byDate('dailyReflections', from, to),
    },
    examReflections: {
      ...crudRepository(db, 'examReflections'),
      listByExam: (examId: Id) => db.getAllFromIndex('examReflections', 'byExam', examId),
    },
    weeklyReflections: {
      ...crudRepository(db, 'weeklyReflections'),
      listByWeek: (weekId: WeekId) => db.getAllFromIndex('weeklyReflections', 'byWeek', weekId),
    },
    insights: {
      ...crudRepository(db, 'insights'),
      listByStatus: (status: string) => db.getAllFromIndex('insights', 'byStatus', status),
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

/** Alles, was eine Wochenansicht braucht – auch offline aus dem Schnappschuss. */
export async function getWeekOverview(db: EigenwaertsDatabase, weekId: WeekId) {
  const repos = createRepositories(db);
  const [snapshot, assignments, packages, exams, conflicts] = await Promise.all([
    repos.weekSnapshots.getLatest(weekId),
    repos.assignments.listByWeek(weekId),
    repos.assignmentPackages.listByWeek(weekId),
    repos.exams.listByWeek(weekId),
    repos.importConflicts.listOpen(weekId),
  ]);
  const examPackages = (await Promise.all(exams.map((e) => repos.examLearningPackages.listByExam(e.id)))).flat();
  return { weekId, snapshot: snapshot ?? null, assignments, packages, exams, examPackages, openConflicts: conflicts };
}
