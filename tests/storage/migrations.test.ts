import { beforeEach, describe, expect, it } from 'vitest';
import { NOW, makePackage, resetIndexedDb } from '../helpers';
import {
  MIGRATIONS,
  MigrationError,
  STORE_NAMES,
  checkMigrationList,
  createRepositories,
  latestVersion,
  openDatabase,
  type Migration,
} from '../../src/storage';
import { SCHEMA_VERSIONS, type Subject } from '../../src/types';

const TEST_DB = 'eigenwaerts-migrationstest';

const subject: Subject = {
  id: 'fach:mathe',
  schemaVersion: SCHEMA_VERSIONS.subject,
  createdAt: NOW,
  updatedAt: NOW,
  name: 'Mathematik',
  shortName: null,
  color: 'himmelblau',
  icon: null,
  importNames: ['Mathematik', 'Mathe'],
  archived: false,
};

/** Dummy-Migration v2: neuer Index, neuer Store, Daten-Umbau (additiv) – sichert den Mechanismus ab. */
const dummyV2: Migration = {
  version: 2,
  description: 'Test: Kurzname nachtragen, Index byName, Store notizen',
  async migrate(db, tx) {
    db.createObjectStore('notizen', { keyPath: 'id' });
    const subjects = tx.objectStore('subjects');
    subjects.createIndex('byName', 'name');
    let cursor = await subjects.openCursor();
    while (cursor) {
      const value = cursor.value as Subject;
      if (value.shortName === null) await cursor.update({ ...value, shortName: value.name.slice(0, 2).toUpperCase() });
      cursor = await cursor.continue();
    }
  },
};

const failingV2: Migration = {
  version: 2,
  description: 'Test: schlägt mitten in der Migration fehl',
  async migrate(_db, tx) {
    const subjects = tx.objectStore('subjects');
    await subjects.clear();
    throw new Error('absichtlicher Fehler');
  },
};

beforeEach(() => resetIndexedDb());

describe('Migrationsliste', () => {
  it('ist lückenlos aufsteigend ab Version 1', () => {
    expect(checkMigrationList(MIGRATIONS)).toEqual([]);
    expect(latestVersion()).toBe(MIGRATIONS.length);
    expect(checkMigrationList([])).toHaveLength(1);
    expect(checkMigrationList([MIGRATIONS[0]!, { ...dummyV2, version: 3 }])).toHaveLength(1);
  });

  it('lehnt eine fehlerhafte Liste beim Öffnen ab', async () => {
    await expect(openDatabase({ name: TEST_DB, migrations: [dummyV2] })).rejects.toBeInstanceOf(MigrationError);
  });
});

describe('v1 – Grundstruktur', () => {
  it('legt alle Object Stores mit ihren Indizes an', async () => {
    const db = await openDatabase({ name: TEST_DB });
    expect(db.version).toBe(1);
    expect([...db.objectStoreNames].sort()).toEqual([...STORE_NAMES].sort());
    const tx = db.transaction(STORE_NAMES, 'readonly');
    const indexes = Object.fromEntries(STORE_NAMES.map((s) => [s, [...tx.objectStore(s).indexNames].sort()]));
    expect(indexes).toMatchObject({
      assignments: ['byWeek'],
      exams: ['byDate', 'byWeek'],
      assignmentPackages: ['byAssignment', 'byWeek'],
      importConflicts: ['byStatus', 'byTarget', 'byWeek'],
      weekSnapshots: ['byWeek'],
    });
    expect(tx.objectStore('exams').index('byWeek').multiEntry).toBe(true);
    db.close();
  });

  it('erneutes Öffnen derselben Version lässt Daten unverändert', async () => {
    let db = await openDatabase({ name: TEST_DB });
    await createRepositories(db).subjects.put(subject);
    db.close();
    db = await openDatabase({ name: TEST_DB });
    expect(await createRepositories(db).subjects.get(subject.id)).toEqual(subject);
    db.close();
  });
});

describe('v1 → v2 (Dummy-Migration)', () => {
  it('migriert additiv und erhält alle bestehenden Daten', async () => {
    const v1Db = await openDatabase({ name: TEST_DB, migrations: [MIGRATIONS[0]!] });
    const repos = createRepositories(v1Db);
    const pkg = makePackage('paket:1', '2026-KW49:2026-KW49-MA-01', '2026-KW49', [24, 25], 'geschafft');
    await repos.subjects.put(subject);
    await repos.subjects.put({ ...subject, id: 'fach:deutsch', name: 'Deutsch', shortName: 'D' });
    await repos.assignmentPackages.put(pkg);
    v1Db.close();

    const v2Db = await openDatabase({ name: TEST_DB, migrations: [MIGRATIONS[0]!, dummyV2] });
    expect(v2Db.version).toBe(2);
    expect([...v2Db.objectStoreNames]).toContain('notizen');
    const repos2 = createRepositories(v2Db);
    expect(await repos2.subjects.get('fach:mathe')).toEqual({ ...subject, shortName: 'MA' });
    expect((await repos2.subjects.get('fach:deutsch'))?.shortName).toBe('D');
    expect(await repos2.assignmentPackages.get('paket:1')).toEqual(pkg);
    // neuer Index funktioniert auf Altdaten
    const tx = v2Db.transaction('subjects', 'readonly');
    const viaIndex = await (tx.objectStore('subjects') as unknown as { index(n: string): { getAll(k: string): Promise<Subject[]> } })
      .index('byName')
      .getAll('Deutsch');
    expect(viaIndex.map((s) => s.id)).toEqual(['fach:deutsch']);
    v2Db.close();
  });

  it('bricht bei einem Fehler ab: Version und Daten bleiben auf v1', async () => {
    const v1Db = await openDatabase({ name: TEST_DB, migrations: [MIGRATIONS[0]!] });
    await createRepositories(v1Db).subjects.put(subject);
    v1Db.close();

    await expect(openDatabase({ name: TEST_DB, migrations: [MIGRATIONS[0]!, failingV2] })).rejects.toThrow(
      /Datenbank-Migration fehlgeschlagen: absichtlicher Fehler/,
    );

    const again = await openDatabase({ name: TEST_DB, migrations: [MIGRATIONS[0]!] });
    expect(again.version).toBe(1);
    expect(await createRepositories(again).subjects.get(subject.id)).toEqual(subject);
    again.close();
  });
});
