import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { createRepositories, exportAll, type EigenwaertsDatabase } from '../../src/storage';
import {
  IMPORT_MESSAGES,
  checkForNewWeeks,
  createManualAssignment,
  cutPackage,
  importLocalWeekFile,
  resolveConflictWithPackages,
  schedulePackage,
  setPackageMinutes,
  setPackageStatus,
} from '../../src/features/homework/services';
import { checkPackageInvariants, missingPages } from '../../src/features/homework/logic';
import { T1, WEDNESDAY, fakeServer, indexOf, offlineFetch, serviceOptions } from './fixtures';

const BASE = '/eigenwaerts/';
const MA01 = '2026-KW49:2026-KW49-MA-01';
const SU01 = '2026-KW49:2026-KW49-SU-01';

let db: EigenwaertsDatabase;
let repos: ReturnType<typeof createRepositories>;
let opts: ReturnType<typeof serviceOptions>;

beforeEach(async () => {
  db = await freshDb();
  repos = createRepositories(db);
  opts = serviceOptions();
});

function serverWith(...weekPlans: ReturnType<typeof plans.kw49r1>[]) {
  const files: Record<string, unknown> = { [`${BASE}data/index.json`]: indexOf(...weekPlans.map((plan) => ({ plan }))) };
  for (const p of weekPlans) files[`${BASE}data/weeks/${p.weekId}.json`] = p;
  return fakeServer(files);
}

describe('checkForNewWeeks', () => {
  it('(1) erkennt einen neuen Plan, importiert ihn und legt Standard-Pakete an', async () => {
    const server = serverWith(plans.kw49r1(), plans.kw50r1());
    const r = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: server.fetchImpl, now: T1 });
    expect(r.ok).toBe(true);
    expect(r.offline).toBe(false);
    expect(r.weeks.map((w) => [w.weekId, w.status])).toEqual([
      ['2026-KW49', 'neu'],
      ['2026-KW50', 'neu'],
    ]);
    expect(r.message).toBe('2 neue Wochen sind da.');
    // Abruf ohne Cache, mit Cache-Busting, unter dem Unterpfad
    expect(server.calls[0]?.url).toMatch(/^\/eigenwaerts\/data\/index\.json\?t=\d+$/);
    expect(server.calls.every((c) => c.cache === 'no-store')).toBe(true);
    expect(server.calls.map((c) => c.url.split('?')[0])).toEqual([
      '/eigenwaerts/data/index.json',
      '/eigenwaerts/data/weeks/2026-KW49.json',
      '/eigenwaerts/data/weeks/2026-KW50.json',
    ]);
    const assignments = await repos.assignments.listByWeek('2026-KW49');
    expect(assignments).toHaveLength(3);
    const packages = await repos.assignmentPackages.listByWeek('2026-KW49');
    expect(packages).toHaveLength(3);
    for (const a of assignments) expect(checkPackageInvariants(a, packages)).toEqual([]);
    expect(await repos.weekSnapshots.getLatest('2026-KW49')).toMatchObject({ revision: 1 });
    expect((await repos.subjects.list()).length).toBeGreaterThan(0);
  });

  it('(2) erneuter Abgleich lädt nichts nach und erzeugt keine Duplikate (auch keine Pakete)', async () => {
    const server = serverWith(plans.kw49r1());
    await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: server.fetchImpl, now: T1 });
    const before = await exportAll(db, T1);
    server.calls.length = 0;
    const again = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: server.fetchImpl, now: T1 });
    expect(again.weeks.map((w) => w.status)).toEqual(['unverändert']);
    expect(again.message).toBe(IMPORT_MESSAGES.upToDate);
    expect(server.calls).toHaveLength(1); // nur der Index
    expect(await exportAll(db, T1)).toEqual(before);

    // Auch ein lokaler Doppelimport derselben Datei ändert nichts
    const local = await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), opts);
    expect(local).toMatchObject({ ok: true, status: 'bereits-importiert', createdPackages: [] });
    expect(await exportAll(db, T1)).toEqual(before);
  });

  it('gleiche Revision mit neuerem updatedAt: wird geprüft, bleibt aber unverändert', async () => {
    const server = serverWith(plans.kw49r1());
    await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: server.fetchImpl, now: T1 });
    const p = { ...plans.kw49r1(), updatedAt: '2026-12-01T09:00:00Z' };
    const s2 = fakeServer({
      [`${BASE}data/index.json`]: indexOf({ plan: p, updatedAt: '2026-12-01T09:00:00Z' }),
      [`${BASE}data/weeks/2026-KW49.json`]: p,
    });
    const r = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: s2.fetchImpl, now: T1 });
    expect(r.weeks.map((w) => w.status)).toEqual(['unverändert']);
    expect(await repos.assignmentPackages.count()).toBe(3);
  });

  it('Offline/Fetch-Fehler: freundliche Meldung, keine Exception, bisherige Daten bleiben', async () => {
    await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: serverWith(plans.kw49r1()).fetchImpl, now: T1 });
    const before = await exportAll(db, T1);
    const r = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: offlineFetch, now: T1 });
    expect(r).toMatchObject({ ok: false, offline: true, weeks: [] });
    expect(r.message).toBe('Gerade kein Internet. Deine bisherigen Wochen sind trotzdem da.');
    expect(await exportAll(db, T1)).toEqual(before);

    const notFound = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: fakeServer({}).fetchImpl, now: T1 });
    expect(notFound).toMatchObject({ ok: false, offline: false, message: IMPORT_MESSAGES.serverError });
    const broken = await checkForNewWeeks({
      ...opts,
      db,
      baseUrl: BASE,
      fetchImpl: fakeServer({ [`${BASE}data/index.json`]: '{kaputt' }).fetchImpl,
      now: T1,
    });
    expect(broken).toMatchObject({ ok: false, message: IMPORT_MESSAGES.serverError });
    const invalid = await checkForNewWeeks({
      ...opts,
      db,
      baseUrl: BASE,
      fetchImpl: fakeServer({ [`${BASE}data/index.json`]: { weeks: 'nein' } }).fetchImpl,
      now: T1,
    });
    expect(invalid).toMatchObject({ ok: false, message: IMPORT_MESSAGES.badIndex });
  });

  it('Teilerfolg: eine kaputte Woche hindert die andere nicht', async () => {
    const bad = { ...plans.kw50r1(), tasks: 'keine' };
    const server = fakeServer({
      [`${BASE}data/index.json`]: indexOf({ plan: plans.kw49r1() }, { plan: plans.kw50r1() }),
      [`${BASE}data/weeks/2026-KW49.json`]: plans.kw49r1(),
      [`${BASE}data/weeks/2026-KW50.json`]: bad,
    });
    const r = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: server.fetchImpl, now: T1 });
    expect(r.ok).toBe(true);
    expect(r.weeks.map((w) => [w.weekId, w.status])).toEqual([
      ['2026-KW49', 'neu'],
      ['2026-KW50', 'fehler'],
    ]);
    expect(r.weeks[1]?.message).toBe(IMPORT_MESSAGES.badWeek);
    expect(r.message).toBe('Eine neue Woche ist da. Eine Woche konnte gerade nicht geladen werden.');
    expect(await repos.weekSnapshots.listWeekIds()).toEqual(['2026-KW49']);
  });

  it('Konflikt (höhere Revision) überschreibt weder Pakete noch Planung; neue Aufgabe bekommt ein Paket', async () => {
    await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: serverWith(plans.kw49r1()).fetchImpl, now: T1 });
    // Kind zerlegt, schätzt, plant ein und hakt ab
    expect((await cutPackage(db, MA01, 25, opts)).ok).toBe(true);
    const [front, back] = (await repos.assignmentPackages.listByAssignment(MA01)).sort((a, b) => a.order - b.order);
    await setPackageMinutes(db, front!.id, 30, opts);
    await setPackageMinutes(db, back!.id, 30, opts);
    const placed = await schedulePackage(db, back!.id, { date: WEDNESDAY, startTime: '15:00' }, opts);
    expect(placed.ok).toBe(true);
    await setPackageStatus(db, front!.id, 'geschafft', opts);
    const packagesBefore = await repos.assignmentPackages.listByAssignment(MA01);
    const eventsBefore = await repos.calendarEvents.list();

    const r = await checkForNewWeeks({ ...opts, db, baseUrl: BASE, fetchImpl: serverWith(plans.kw49r2()).fetchImpl, now: T1 });
    const week = r.weeks[0]!;
    expect(week.status).toBe('aktualisiert');
    const maConflict = week.conflicts?.find((c) => c.targetId === MA01);
    expect(maConflict).toMatchObject({ kind: 'aufgabe-geaendert', hasProgress: true });
    expect(maConflict?.affectedPackageIds.sort()).toEqual(packagesBefore.map((p) => p.id).sort());
    expect(r.message).toContain('warten auf deine Entscheidung');

    expect(await repos.assignmentPackages.listByAssignment(MA01)).toEqual(packagesBefore);
    expect(await repos.calendarEvents.list()).toEqual(eventsBefore);
    expect((await repos.assignments.get(MA01))?.pages).toEqual([24, 25, 26, 27]);
    // neu hinzugekommene Aufgabe (ohne Seiten) hat genau ein Paket
    expect(await repos.assignmentPackages.listByAssignment(SU01)).toHaveLength(1);
    expect(week.createdPackages).toBe(1);

    // „uebernehmen“: Paket mit Seite 27 wird gemeldet, nicht gelöscht
    const res = await resolveConflictWithPackages(db, maConflict!.id, 'uebernehmen', opts);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.report.packagesWithMissingPages).toEqual([{ packageId: back!.id, pages: [27] }]);
    expect(res.report.addedPackages).toEqual([]);
    expect(res.report.message).toContain('bleibt erhalten');
    const after = await repos.assignmentPackages.listByAssignment(MA01);
    expect(after.map((p) => p.id).sort()).toEqual(packagesBefore.map((p) => p.id).sort());
    const assignment = (await repos.assignments.get(MA01))!;
    expect(assignment.pages).toEqual([24, 25, 26]);
    expect(missingPages(after.find((p) => p.id === back!.id)!, assignment)).toEqual([27]);
    expect(await repos.calendarEvents.list()).toEqual(eventsBefore);
    expect(after.find((p) => p.id === front!.id)?.status).toBe('geschafft');
  });

  it('„uebernehmen“ mit zusätzlichen Seiten legt ein neues offenes Paket nur für diese Seiten an', async () => {
    await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), opts);
    const r2 = plans.kw49r1();
    r2.revision = 2;
    r2.tasks[0]!.pages = [24, 25, 26, 27, 28, 29];
    const local = await importLocalWeekFile(db, JSON.stringify(r2), opts);
    expect(local.ok).toBe(true);
    if (!local.ok) return;
    const conflict = local.conflicts.find((c) => c.targetId === MA01)!;
    const res = await resolveConflictWithPackages(db, conflict.id, 'uebernehmen', opts);
    expect(res.ok && res.report.addedPackages.map((p) => p.pages)).toEqual([[28, 29]]);
    const a = (await repos.assignments.get(MA01))!;
    expect(checkPackageInvariants(a, await repos.assignmentPackages.listByAssignment(MA01))).toEqual([]);
  });
});

describe('importLocalWeekFile', () => {
  it('kein JSON oder ungültiger Plan: verständliche Meldung, keine Exception', async () => {
    expect(await importLocalWeekFile(db, 'das ist kein json', opts)).toMatchObject({ ok: false, message: IMPORT_MESSAGES.notJson });
    const bad = await importLocalWeekFile(db, JSON.stringify({ ...plans.kw49r1(), weekId: 'KW49' }), opts);
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.errors.length).toBeGreaterThan(0);
    expect(await db.count('assignments')).toBe(0);
  });

  it('gleiche Revision mit anderem Inhalt wird abgelehnt', async () => {
    await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), opts);
    const changed = plans.kw49r1();
    changed.tasks[0]!.description = 'anders';
    const r = await importLocalWeekFile(db, JSON.stringify(changed), opts);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('Revision');
  });
});

describe('createManualAssignment', () => {
  it('speichert über putManual mit ID manuell:…, legt Fach und genau ein Paket an', async () => {
    const r = await createManualAssignment(
      db,
      { subject: 'Englisch', material: 'Heft', description: 'Wörter üben', pages: '24-27, 30', required: false, dueDate: '2026-12-04' },
      opts,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.assignment.id).toMatch(/^manuell:/);
    expect(await repos.assignments.get(r.assignment.id)).toMatchObject({ source: 'manual', pages: [24, 25, 26, 27, 30], weekId: '2026-KW49' });
    expect(await repos.assignmentPackages.listByAssignment(r.assignment.id)).toEqual([r.pkg]);
    expect(r.pkg).toMatchObject({ required: false, estimatedAt: null });
    expect((await repos.subjects.list()).map((s) => s.name)).toEqual(['Englisch']);
  });

  it('ungültige Eingaben werden freundlich abgelehnt', async () => {
    const r = await createManualAssignment(db, { subject: '', pages: '1-' }, opts);
    expect(r.ok).toBe(false);
    expect(await db.count('assignments')).toBe(0);
  });
});
