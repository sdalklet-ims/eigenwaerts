// Geordnete, additive Migrationsliste der IndexedDB.
// Regeln: nie eine bestehende Migration aendern, nur neue anhaengen (version = vorherige + 1),
// immer verlustfrei, jede Migration mit Test (tests/storage/migrations.test.ts).

import type { IDBPDatabase, IDBPTransaction } from 'idb';

/** Migrationen arbeiten bewusst untypisiert: sie beschreiben historische Staende. */
export type MigrationDb = IDBPDatabase<unknown>;
export type MigrationTx = IDBPTransaction<unknown, string[], 'versionchange'>;

export interface Migration {
  version: number;
  description: string;
  migrate(db: MigrationDb, tx: MigrationTx): void | Promise<void>;
}

/** v1: alle Object Stores und Indizes des ersten Datenmodells. */
const v1: Migration = {
  version: 1,
  description: 'Grundstruktur: schulische und persönliche Datenbereiche',
  migrate(db) {
    const withIndexes = (name: string, indexes: Array<[string, string, IDBIndexParameters?]> = []) => {
      const store = db.createObjectStore(name, { keyPath: 'id' });
      for (const [indexName, keyPath, options] of indexes) store.createIndex(indexName, keyPath, options);
    };
    // Schulisch
    withIndexes('weekSnapshots', [['byWeek', 'weekId']]);
    withIndexes('assignments', [['byWeek', 'weekId']]);
    withIndexes('exams', [
      ['byWeek', 'weekIds', { multiEntry: true }],
      ['byDate', 'date'],
    ]);
    withIndexes('importConflicts', [
      ['byWeek', 'weekId'],
      ['byTarget', 'targetId'],
      ['byStatus', 'status'],
    ]);
    // Persoenlich
    withIndexes('profile');
    withIndexes('settings');
    withIndexes('learningProfiles', [['byDate', 'date']]);
    withIndexes('subjects');
    withIndexes('recurringEvents');
    withIndexes('calendarEvents', [
      ['byDate', 'date'],
      ['byRecurringEvent', 'recurringEventId'],
    ]);
    withIndexes('hortContainers', [['byDate', 'date']]);
    withIndexes('assignmentPackages', [
      ['byAssignment', 'assignmentId'],
      ['byWeek', 'weekId'],
    ]);
    withIndexes('examLearningPackages', [['byExam', 'examId']]);
    withIndexes('dailyReflections', [['byDate', 'date']]);
    withIndexes('examReflections', [['byExam', 'examId']]);
    withIndexes('weeklyReflections', [['byWeek', 'weekId']]);
    withIndexes('insights', [['byStatus', 'status']]);
  },
};

export const MIGRATIONS: readonly Migration[] = [v1];

/** Prueft, dass die Liste mit 1 beginnt und lueckenlos aufsteigt. */
export function checkMigrationList(migrations: readonly Migration[]): string[] {
  const problems: string[] = [];
  if (migrations.length === 0) problems.push('Die Migrationsliste ist leer.');
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) problems.push(`Migration an Position ${i + 1} hat Version ${m.version}, erwartet ${i + 1}.`);
  });
  return problems;
}

export function latestVersion(migrations: readonly Migration[] = MIGRATIONS): number {
  return migrations[migrations.length - 1]?.version ?? 0;
}
