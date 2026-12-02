import { beforeEach, describe, expect, it } from 'vitest';
import { LATER, NOW, freshDb, makeExamPackage, makePackage, plans } from '../helpers';
import {
  createRepositories,
  getWeekOverview,
  importWeekFromJson,
  importWeekPlan,
  planWeekImport,
  resolveImportConflict,
  type EigenwaertsDatabase,
} from '../../src/storage';
import { SCHEMA_VERSIONS, type WeeklyAssignment } from '../../src/types';

const MA01 = '2026-KW49:2026-KW49-MA-01';
const DE01 = '2026-KW49:2026-KW49-DE-01';
const MA02 = '2026-KW49:2026-KW49-MA-02';
const SU01 = '2026-KW49:2026-KW49-SU-01';
const EXAM_MA = 'EX-2026-12-11-MA';

let db: EigenwaertsDatabase;
let repos: ReturnType<typeof createRepositories>;

beforeEach(async () => {
  db = await freshDb();
  repos = createRepositories(db);
});

describe('Erstimport und Doppelimport', () => {
  it('importiert eine neue Woche mit Schnappschuss, Aufgaben und Klassenarbeit', async () => {
    const result = await importWeekPlan(db, plans.kw49r1(), NOW);
    expect(result.status).toBe('neu');
    expect(result.summary).toEqual({ addedAssignments: 3, unchangedAssignments: 0, addedExams: 1, unchangedExams: 0, conflicts: 0 });
    expect(result.message).toBe('2026-KW49 wurde importiert. 3 neue Aufgaben, 1 neue Klassenarbeit.');

    const assignments = await repos.assignments.listByWeek('2026-KW49');
    expect(assignments.map((a) => a.id).sort()).toEqual([DE01, MA01, MA02].sort());
    const ma = await repos.assignments.get(MA01);
    expect(ma).toMatchObject({ source: 'import', sourceTaskId: '2026-KW49-MA-01', revision: 1, pages: [24, 25, 26, 27], withdrawn: null });

    const exam = await repos.exams.get(EXAM_MA);
    expect(exam).toMatchObject({ time: null, weekIds: ['2026-KW49'], firstWeekId: '2026-KW49', source: 'import' });

    const snapshot = await repos.weekSnapshots.getLatest('2026-KW49');
    expect(snapshot?.id).toBe('2026-KW49@r1');
    expect(snapshot?.data).toEqual(plans.kw49r1());
  });

  it('ein zweiter Import derselben Revision erzeugt keine Duplikate und ändert nichts', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    const before = await getWeekOverview(db, '2026-KW49');

    const again = await importWeekPlan(db, plans.kw49r1(), LATER);
    expect(again.status).toBe('bereits-importiert');
    expect(again.assignmentsToPut).toEqual([]);

    // Auch reine Metadaten-Unterschiede gelten als derselbe Plan.
    const withMeta = { ...plans.kw49r1(), $schema: 'x', updatedAt: '2026-12-01T00:00:00Z' };
    expect((await importWeekPlan(db, withMeta, LATER)).status).toBe('bereits-importiert');

    expect(await getWeekOverview(db, '2026-KW49')).toEqual(before);
    expect(await repos.weekSnapshots.listByWeek('2026-KW49')).toHaveLength(1);
    expect(await db.count('assignments')).toBe(3);
    expect(await db.count('exams')).toBe(1);
  });

  it('lehnt gleiche Revision mit anderem Inhalt ab und ignoriert ältere Revisionen', async () => {
    await importWeekPlan(db, plans.kw49r2(), NOW);
    const changed = plans.kw49r2();
    changed.tasks[0]!.pages = [1];
    const rejected = await importWeekPlan(db, changed, LATER);
    expect(rejected.status).toBe('abgelehnt');
    expect(rejected.message).toMatch(/Revision muss erhöht werden|Revision erhöht werden/);

    const old = await importWeekPlan(db, plans.kw49r1(), LATER);
    expect(old.status).toBe('veraltet');
    expect((await repos.assignments.get(MA01))?.pages).toEqual([24, 25, 26]);
    expect(await repos.weekSnapshots.listByWeek('2026-KW49')).toHaveLength(1);
  });

  it('validiert vor dem Import und schreibt bei ungültigen Daten nichts', async () => {
    const result = await importWeekFromJson(db, { ...plans.kw49r1(), weekId: 'KW49' }, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.message).toContain('Woche');
    expect(await db.count('weekSnapshots')).toBe(0);
    expect(await db.count('assignments')).toBe(0);

    const ok = await importWeekFromJson(db, plans.kw49r1(), NOW);
    expect(ok.ok && ok.plan.status).toBe('neu');
  });
});

describe('Höhere Revision → Konflikte statt Überschreiben', () => {
  async function setupWithPackages() {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    const packages = [
      makePackage('paket:ma-1', MA01, '2026-KW49', [24, 25], 'geschafft', 'termin:1'),
      makePackage('paket:ma-2', MA01, '2026-KW49', [26, 27], 'offen'),
      makePackage('paket:de-1', DE01, '2026-KW49', [18, 19], 'angefangen'),
    ];
    for (const p of packages) await repos.assignmentPackages.put(p);
    const manual: WeeklyAssignment = {
      id: 'manuell:lesen',
      schemaVersion: SCHEMA_VERSIONS.weeklyAssignment,
      createdAt: NOW,
      updatedAt: NOW,
      source: 'manual',
      sourceTaskId: null,
      weekId: '2026-KW49',
      revision: 0,
      subject: 'Deutsch',
      material: 'Lesebuch',
      description: 'Eine Geschichte lesen',
      pages: [],
      exercises: [],
      required: false,
      dueDate: null,
      importedAt: null,
      withdrawn: null,
    };
    expect(await repos.assignments.putManual(manual)).toEqual({ ok: true });
    return { packages, manual };
  }

  it('ergänzt neue Aufgaben, meldet Änderungen/Streichungen als Konflikte und lässt Pakete unangetastet', async () => {
    const { packages, manual } = await setupWithPackages();
    const ma01Before = await repos.assignments.get(MA01);

    const result = await importWeekPlan(db, plans.kw49r2(), LATER);
    expect(result.status).toBe('aktualisiert');
    expect(result.previousRevision).toBe(1);
    expect(result.summary).toMatchObject({ addedAssignments: 1, unchangedAssignments: 1, unchangedExams: 1, conflicts: 2 });

    const byKind = Object.fromEntries(result.conflicts.map((c) => [c.kind, c]));
    const changed = byKind['aufgabe-geaendert'];
    expect(changed?.kind === 'aufgabe-geaendert' && changed.changedFields).toEqual(['description', 'pages']);
    expect(changed?.targetId).toBe(MA01);
    expect(changed?.affectedPackageIds.sort()).toEqual(['paket:ma-1', 'paket:ma-2']);
    expect(changed?.hasProgress).toBe(true);
    expect(changed?.message).toContain('Beschreibung, Seiten');
    expect(byKind['aufgabe-entfernt']?.targetId).toBe(DE01);

    // Nichts still ueberschrieben:
    expect(await repos.assignments.get(MA01)).toEqual(ma01Before);
    expect((await repos.assignments.get(DE01))?.withdrawn).toBeNull();
    expect(await repos.assignmentPackages.list()).toEqual(expect.arrayContaining(packages));
    expect(await db.count('assignmentPackages')).toBe(3);
    expect(await repos.assignments.get(manual.id)).toEqual(manual);
    // Neue Aufgabe ergaenzt, beide Revisionen als Schnappschuss vorhanden:
    expect((await repos.assignments.get(SU01))?.revision).toBe(2);
    expect((await repos.weekSnapshots.listByWeek('2026-KW49')).map((s) => s.revision).sort()).toEqual([1, 2]);
    // Konflikte sind gespeichert und bleiben nach erneutem Import erhalten:
    expect(await repos.importConflicts.listOpen('2026-KW49')).toHaveLength(2);
    expect((await importWeekPlan(db, plans.kw49r2(), LATER)).status).toBe('bereits-importiert');
    expect(await repos.importConflicts.listOpen('2026-KW49')).toHaveLength(2);
  });

  it('setzt Entscheidungen um: übernehmen ändert nur die Aufgabe, beibehalten nichts', async () => {
    const { packages } = await setupWithPackages();
    const { conflicts } = await importWeekPlan(db, plans.kw49r2(), LATER);
    const changed = conflicts.find((c) => c.kind === 'aufgabe-geaendert')!;
    const removed = conflicts.find((c) => c.kind === 'aufgabe-entfernt')!;
    const createdAt = (await repos.assignments.get(MA01))!.createdAt;

    const r1 = await resolveImportConflict(db, changed.id, 'uebernehmen', LATER);
    expect(r1.ok).toBe(true);
    const ma = await repos.assignments.get(MA01);
    expect(ma).toMatchObject({ pages: [24, 25, 26], revision: 2, createdAt, updatedAt: LATER });

    const r2 = await resolveImportConflict(db, removed.id, 'beibehalten', LATER);
    expect(r2.ok).toBe(true);
    expect((await repos.assignments.get(DE01))?.withdrawn).toBeNull();

    // Pakete bleiben exakt erhalten (auch Seite 27, die es nicht mehr gibt).
    expect(await repos.assignmentPackages.list()).toEqual(expect.arrayContaining(packages));
    expect(await repos.importConflicts.listOpen()).toEqual([]);
    // Doppelte Entscheidung wird abgewiesen, ohne Exception.
    expect(await resolveImportConflict(db, changed.id, 'beibehalten', LATER)).toEqual({
      ok: false,
      message: 'Über diese Änderung wurde schon entschieden.',
    });

    // Revision 3 mit gleichem Inhalt wie 2: keine neue Frage zur beibehaltenen Aufgabe.
    const r3 = await importWeekPlan(db, { ...plans.kw49r2(), revision: 3 }, LATER);
    expect(r3.conflicts).toEqual([]);
  });

  it('streichen übernehmen: Aufgabe bleibt als gestrichen erhalten', async () => {
    await setupWithPackages();
    const { conflicts } = await importWeekPlan(db, plans.kw49r2(), LATER);
    const removed = conflicts.find((c) => c.kind === 'aufgabe-entfernt')!;
    await resolveImportConflict(db, removed.id, 'uebernehmen', LATER);
    const de = await repos.assignments.get(DE01);
    expect(de?.withdrawn).toEqual({ weekId: '2026-KW49', revision: 2, at: LATER });
    expect(await repos.assignmentPackages.listByAssignment(DE01)).toHaveLength(1);
  });

  it('ältere offene Konflikte werden durch eine neuere Revision überholt', async () => {
    await setupWithPackages();
    await importWeekPlan(db, plans.kw49r2(), LATER);
    // Revision 3 stellt MA-01 und DE-01 wieder wie in Revision 1 her (SU-01 entfaellt wieder).
    const r3 = { ...plans.kw49r1(), revision: 3 };
    const result = await importWeekPlan(db, r3, LATER);
    expect(result.conflicts.map((c) => [c.kind, c.targetId])).toEqual([['aufgabe-entfernt', SU01]]);
    const all = await repos.importConflicts.listByWeek('2026-KW49');
    const status = Object.fromEntries(all.map((c) => [`${c.targetId}@${c.revision}`, c.status]));
    expect(status).toEqual({ [`${MA01}@2`]: 'ueberholt', [`${DE01}@2`]: 'ueberholt', [`${SU01}@3`]: 'offen' });
  });

  it('importierte Einträge sind vor direktem Ändern/Löschen geschützt', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    const ma = (await repos.assignments.get(MA01))!;
    expect((await repos.assignments.putManual({ ...ma, pages: [] })).ok).toBe(false);
    expect((await repos.assignments.putManual({ ...ma, source: 'manual' })).ok).toBe(false);
    expect((await repos.assignments.deleteManual(MA01)).ok).toBe(false);
    expect((await repos.exams.deleteManual(EXAM_MA)).ok).toBe(false);
    expect(await repos.assignments.get(MA01)).toEqual(ma);
  });
});

describe('Klassenarbeiten über mehrere Wochen', () => {
  it('erkennt eine bereits importierte Klassenarbeit an ihrer ID', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    await repos.examLearningPackages.put(makeExamPackage('lern:1', EXAM_MA, 'geschafft'));

    const result = await importWeekPlan(db, plans.kw50r1(), LATER);
    expect(result.status).toBe('neu');
    expect(result.knownExamIds).toEqual([EXAM_MA]);
    expect(result.summary).toMatchObject({ addedExams: 1, unchangedExams: 1, conflicts: 0 });
    expect(result.message).toContain('1 bereits bekannte Klassenarbeit');

    expect(await db.count('exams')).toBe(2);
    const exam = await repos.exams.get(EXAM_MA);
    expect(exam).toMatchObject({ weekIds: ['2026-KW49', '2026-KW50'], firstWeekId: '2026-KW49', weekId: '2026-KW49', revision: 1 });
    expect((await repos.exams.listByWeek('2026-KW49')).map((e) => e.id)).toEqual([EXAM_MA]);
    expect((await repos.exams.listByWeek('2026-KW50')).map((e) => e.id).sort()).toEqual([EXAM_MA, 'EX-2026-12-16-DE']);
    expect(await repos.examLearningPackages.listByExam(EXAM_MA)).toHaveLength(1);
    expect(await repos.exams.listByDateRange('2026-12-07', '2026-12-13')).toHaveLength(1);
  });

  it('abweichende Angaben aus einer anderen Woche werden zum Konflikt, nicht überschrieben', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    await repos.examLearningPackages.put(makeExamPackage('lern:1', EXAM_MA, 'angefangen'));
    const kw50 = plans.kw50r1();
    kw50.exams[0]!.time = '08:00';
    kw50.exams[0]!.topics.push('Uhrzeiten');

    const result = await importWeekPlan(db, kw50, LATER);
    expect(result.conflicts).toHaveLength(1);
    const c = result.conflicts[0]!;
    expect(c.kind).toBe('pruefung-geaendert');
    expect(c.kind === 'pruefung-geaendert' && c.changedFields).toEqual(['time', 'topics']);
    expect(c.affectedPackageIds).toEqual(['lern:1']);
    expect(c.hasProgress).toBe(true);
    expect((await repos.exams.get(EXAM_MA))?.time).toBeNull();
    expect((await repos.exams.get(EXAM_MA))?.weekIds).toEqual(['2026-KW49', '2026-KW50']);

    await resolveImportConflict(db, c.id, 'uebernehmen', LATER);
    const exam = await repos.exams.get(EXAM_MA);
    expect(exam).toMatchObject({ time: '08:00', weekId: '2026-KW50', firstWeekId: '2026-KW49', weekIds: ['2026-KW49', '2026-KW50'] });
    expect(exam?.topics).toContain('Uhrzeiten');
    expect(await repos.examLearningPackages.listByExam(EXAM_MA)).toEqual([makeExamPackage('lern:1', EXAM_MA, 'angefangen')]);
  });

  it('fehlt eine Klassenarbeit in einer Woche, die andere Wochen noch führen, gibt es keinen Konflikt', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    await importWeekPlan(db, plans.kw50r1(), NOW);
    const r2 = plans.kw49r1();
    r2.revision = 2;
    r2.exams = [];
    const result = await importWeekPlan(db, r2, LATER);
    expect(result.conflicts).toEqual([]);
    expect((await repos.exams.get(EXAM_MA))?.weekIds).toEqual(['2026-KW50']);
    expect((await repos.exams.get(EXAM_MA))?.withdrawn).toBeNull();
  });

  it('fehlt eine Klassenarbeit ganz, wird gefragt', async () => {
    await importWeekPlan(db, plans.kw49r1(), NOW);
    const r2 = plans.kw49r1();
    r2.revision = 2;
    r2.exams = [];
    const result = await importWeekPlan(db, r2, LATER);
    expect(result.conflicts.map((c) => c.kind)).toEqual(['pruefung-entfernt']);
    expect(await repos.exams.get(EXAM_MA)).toBeDefined();
  });
});

describe('planWeekImport (rein)', () => {
  it('hat keine Seiteneffekte und ist deterministisch', () => {
    const ctx = { snapshots: [], assignments: [], exams: [], assignmentPackages: [], examLearningPackages: [], conflicts: [] };
    const plan = plans.kw49r1();
    const a = planWeekImport(ctx, plan, NOW);
    const b = planWeekImport(ctx, plan, NOW);
    expect(a).toEqual(b);
    expect(plan).toEqual(plans.kw49r1());
    expect(a.snapshot?.data).not.toBe(plan);
  });
});
