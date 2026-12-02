import { beforeEach, describe, expect, it } from 'vitest';
import { LATER, NOW, freshDb, makeExamPackage, makePackage, plans } from '../helpers';
import {
  BACKUP_FORMAT,
  STORE_NAMES,
  backupToJson,
  createRepositories,
  exportAll,
  importAll,
  importAllFromJson,
  importWeekPlan,
  openDatabase,
  type EigenwaertsDatabase,
} from '../../src/storage';
import {
  APP_SETTINGS_ID,
  SCHEMA_VERSIONS,
  USER_PROFILE_ID,
  type CalendarEvent,
  type DailyReflection,
} from '../../src/types';

let db: EigenwaertsDatabase;

async function fillWithData(target: EigenwaertsDatabase) {
  const repos = createRepositories(target);
  await importWeekPlan(target, plans.kw49r1(), NOW);
  await importWeekPlan(target, plans.kw49r2(), LATER); // erzeugt Konflikte
  await repos.assignmentPackages.put(makePackage('paket:1', '2026-KW49:2026-KW49-MA-01', '2026-KW49', [24, 25], 'geschafft', 'termin:1'));
  await repos.examLearningPackages.put(makeExamPackage('lern:1', 'EX-2026-12-11-MA'));
  await repos.profile.put({
    id: USER_PROFILE_ID,
    schemaVersion: SCHEMA_VERSIONS.userProfile,
    createdAt: NOW,
    updatedAt: NOW,
    firstName: 'Testkind',
    grade: 3,
    avatar: 'fuchs',
    interests: ['Malen'],
    onboardingCompletedAt: NOW,
  });
  await repos.settings.put({
    id: APP_SETTINGS_ID,
    schemaVersion: SCHEMA_VERSIONS.appSettings,
    createdAt: NOW,
    updatedAt: NOW,
    dataBaseUrl: 'data/',
    dayStart: '07:00',
    dayEnd: '19:00',
    defaultPackageMinutes: 15,
    reducedMotion: false,
    lastIndexCheckAt: null,
    lastBackupAt: null,
  });
  const event: CalendarEvent = {
    id: 'termin:1',
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: NOW,
    updatedAt: NOW,
    title: 'Mathe Seiten 24–25',
    kind: 'aufgabe',
    collisionClass: 'aufgabe',
    date: '2026-12-01',
    startTime: '15:00',
    endTime: '15:30',
    recurringEventId: null,
    packageRef: { type: 'assignmentPackage', id: 'paket:1' },
    hortContainerId: null,
    notes: null,
  };
  await repos.calendarEvents.put(event);
  const reflection: DailyReflection = {
    id: 'tag:2026-12-01',
    schemaVersion: SCHEMA_VERSIONS.dailyReflection,
    createdAt: NOW,
    updatedAt: NOW,
    date: '2026-12-01',
    mood: 4,
    wentWell: 'Ich habe gleich angefangen.',
    wasHard: null,
    helpedMe: 'Pause gemacht',
    packageIds: ['paket:1'],
  };
  await repos.dailyReflections.put(reflection);
}

beforeEach(async () => {
  db = await freshDb();
});

describe('exportAll', () => {
  it('enthält Format, schemaVersion, Zeitstempel und alle Datenbereiche', async () => {
    await fillWithData(db);
    const backup = await exportAll(db, LATER);
    expect(backup).toMatchObject({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: LATER, dbVersion: 1 });
    expect(Object.keys(backup.stores).sort()).toEqual([...STORE_NAMES].sort());
    expect(backup.stores.weekSnapshots).toHaveLength(2);
    expect(backup.stores.importConflicts).toHaveLength(2);
  });

  it('enthält nie Binärdaten oder eingebettete Fotos', async () => {
    const repos = createRepositories(db);
    const pkg = makePackage('paket:foto', 'a', '2026-KW49', [1]);
    await repos.assignmentPackages.put({
      ...pkg,
      // Fremdfelder simulieren versehentlich gespeicherte Bilddaten
      ...({ foto: new Uint8Array([1, 2, 3]), vorschau: 'data:image/png;base64,AAAA' } as object),
    });
    const json = backupToJson(await exportAll(db, LATER));
    expect(json).not.toContain('data:image');
    expect(json).not.toContain('"foto"');
    expect(JSON.parse(json).stores.assignmentPackages[0]).toEqual(pkg);
  });
});

describe('Export → Import (Round-Trip)', () => {
  it('stellt alle Daten in einer leeren Datenbank exakt wieder her', async () => {
    await fillWithData(db);
    const backup = await exportAll(db, LATER);
    const json = backupToJson(backup);

    const target = await openDatabase({ name: 'eigenwaerts-ziel' });
    const result = await importAllFromJson(target, json);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.counts.assignments).toBe(4);

    expect(await exportAll(target, LATER)).toEqual(backup);
    // Abfragen ueber Indizes funktionieren nach der Wiederherstellung
    const repos = createRepositories(target);
    expect(await repos.assignments.listByWeek('2026-KW49')).toHaveLength(4);
    expect(await repos.importConflicts.listOpen('2026-KW49')).toHaveLength(2);
    expect((await repos.weekSnapshots.getLatest('2026-KW49'))?.revision).toBe(2);
    target.close();
  });

  it('ersetzt vorhandene Daten vollständig', async () => {
    await fillWithData(db);
    const backup = await exportAll(db, LATER);
    const repos = createRepositories(db);
    await repos.subjects.put({
      id: 'fach:neu',
      schemaVersion: 1,
      createdAt: LATER,
      updatedAt: LATER,
      name: 'Musik',
      shortName: null,
      color: 'flieder',
      icon: null,
      importNames: [],
      archived: false,
    });
    await repos.dailyReflections.delete('tag:2026-12-01');

    expect((await importAll(db, backup)).ok).toBe(true);
    expect(await repos.subjects.get('fach:neu')).toBeUndefined();
    expect(await repos.dailyReflections.get('tag:2026-12-01')).toBeDefined();
  });
});

describe('importAll – ungültige Sicherungen', () => {
  it('lehnt ungültige Daten mit deutschen Meldungen ab und ändert nichts', async () => {
    await fillWithData(db);
    const before = await exportAll(db, LATER);

    const cases: Array<[unknown, RegExp]> = [
      [null, /Falscher Typ/],
      [{ ...before, format: 'anderes' }, /Format: muss genau "eigenwaerts-backup" sein/],
      [{ ...before, schemaVersion: 99 }, /neueren App-Version/],
      [{ ...before, dbVersion: 99 }, /neueren App-Version/],
      [{ ...before, stores: { ...before.stores, fotos: [] } }, /Unbekanntes Feld „fotos“/],
      [{ ...before, stores: { ...before.stores, subjects: [{ id: 'x' }] } }, /Pflichtangabe „Schemaversion“/],
      [
        { ...before, stores: { ...before.stores, dailyReflections: [...before.stores.dailyReflections!, ...before.stores.dailyReflections!] } },
        /kommt mehrfach vor/,
      ],
      [
        { ...before, stores: { ...before.stores, assignmentPackages: [{ ...before.stores.assignmentPackages![0], schemaVersion: 7 }] } },
        /Strukturversion 7 ist neuer/,
      ],
      [{ ...before, stores: { ...before.stores, assignments: [{ ...before.stores.assignments![0], weekId: undefined }] } }, /„weekId“ fehlt/],
    ];
    for (const [input, pattern] of cases) {
      const result = await importAll(db, JSON.parse(JSON.stringify(input)) as unknown);
      expect(result.ok, String(pattern)).toBe(false);
      if (!result.ok) expect(result.errors.map((e) => e.message).join('\n')).toMatch(pattern);
    }
    expect((await importAllFromJson(db, 'kein json')).ok).toBe(false);
    expect(await exportAll(db, LATER)).toEqual(before);
  });
});
