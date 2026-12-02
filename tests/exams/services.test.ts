import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, makeExamPackage, plans } from '../helpers';
import { createRepositories, exportAll, importAll, importWeekPlan, validateBackup, type EigenwaertsDatabase } from '../../src/storage';
import {
  addExamTopics,
  createExamPackage,
  createExamPackagesFromTopics,
  createManualExam,
  deleteExamPackage,
  deleteManualExam,
  editManualExam,
  examCalendarItems,
  getExamReflection,
  listExamConflicts,
  listExamPackages,
  listExamReflections,
  listExams,
  listUnscheduledExamPackages,
  loadExamBlockInfo,
  loadExamOverview,
  moveExamPackageEvent,
  recallForNewExam,
  recordSelfAssessment,
  renameExamPackageService,
  reorderExamPackagesService,
  resolveExamConflict,
  saveExamReflection,
  scheduleExamPackage,
  setExamLocalAdditions,
  setExamPackageMinutes,
  setExamPackageStatusService,
  syncExamPackagesWithCalendar,
  unscheduleExamPackage,
} from '../../src/features/exams/services';
import { effectiveTime, effectiveTopics, examStatusForEvent } from '../../src/features/exams/logic';
import { syncPackagesWithCalendar } from '../../src/features/homework/services';
import { SCHEMA_VERSIONS, type ExamReflection } from '../../src/types';
import {
  EX_DE,
  EX_MA,
  KW49,
  KW50,
  MONDAY_KW49,
  MONDAY_KW50,
  MONDAY_KW51,
  T0,
  TODAY,
  TUESDAY_KW50,
  hort,
  kw50r2WithExamChange,
  opts,
  play,
  school,
} from './fixtures';

let db: EigenwaertsDatabase;
let o: ReturnType<typeof opts>;

beforeEach(async () => {
  db = await freshDb();
  o = opts();
  await importWeekPlan(db, plans.kw49r1(), T0);
  await importWeekPlan(db, plans.kw50r1(), T0);
});

async function estimatedPackage(examId = EX_MA, minutes = 30, title = 'Einmaleins üben') {
  const r = await createExamPackage(db, examId, { title, plannedMinutes: minutes }, o);
  if (!r.ok) throw new Error(r.message);
  return r.pkg;
}

describe('(14) Prüfungstermine über mehrere Wochen, vorab planbar', () => {
  it('ein Datensatz je Exam-ID, obwohl KW49 und KW50 sie nennen; spätere Arbeit schon jetzt sichtbar', async () => {
    const exams = await listExams(db);
    expect(exams.map((e) => e.id)).toEqual([EX_MA, EX_DE]);
    expect(exams[0]?.weekIds).toEqual([KW49, KW50]);
    const overview = await loadExamOverview(db, o);
    expect(overview.upcoming.map((i) => [i.exam.id, i.dayText])).toEqual([
      [EX_MA, 'in 9 Tagen'],
      [EX_DE, 'in 14 Tagen'],
    ]);
    // Das Diktat (KW51) laesst sich schon in KW49 vorbereiten und einplanen.
    const pkg = await estimatedPackage(EX_DE, 30, 'Wörter mit ie üben');
    const r = await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    expect(r).toMatchObject({ ok: true, action: 'placed' });
  });

  it('Kalender zeigt die Arbeit in ihrer Woche, auch ohne Wochenplan dieser Woche; nach Re-Import unverändert', async () => {
    expect(await examCalendarItems(db, MONDAY_KW49)).toEqual([]);
    expect((await examCalendarItems(db, MONDAY_KW50)).map((i) => [i.examId, i.kind, i.time])).toEqual([[EX_MA, 'tageshinweis', null]]);
    expect((await examCalendarItems(db, MONDAY_KW51)).map((i) => [i.examId, i.dayIndex])).toEqual([[EX_DE, 2]]);
    await importWeekPlan(db, plans.kw49r2(), T0);
    expect(await listExams(db)).toHaveLength(2);
    expect((await examCalendarItems(db, MONDAY_KW50)).map((i) => i.examId)).toEqual([EX_MA]);
  });
});

describe('(15) ohne Uhrzeit kein erfundener Zeitwert', () => {
  it('examCalendarItems, Effektivwerte und Placement-Marken bleiben ohne Uhrzeit', async () => {
    const [item] = await examCalendarItems(db, MONDAY_KW50);
    expect(item).toMatchObject({ time: null, kind: 'tageshinweis', timeSource: null });
    const exam = (await createRepositories(db).exams.get(EX_MA))!;
    expect(exam.time).toBeNull();
    expect(effectiveTime(exam)).toBeNull();
    // Ohne Uhrzeit belegt die Arbeit nichts: Paket am Tag der Arbeit um 15 Uhr geht.
    const pkg = await estimatedPackage();
    expect((await scheduleExamPackage(db, pkg.id, { date: '2026-12-11', startTime: '07:00' }, o)).ok).toBe(true);
  });
});

describe('Fehlende Angaben lokal ergänzen', () => {
  it('lokale Ergänzungen überleben neue Revisionen (auch Übernehmen eines Konflikts)', async () => {
    const r = await setExamLocalAdditions(db, EX_MA, { time: '07:45', topics: ['Uhrzeiten'], notes: 'Geodreieck mitnehmen' }, o);
    expect(r.ok).toBe(true);
    const repos = createRepositories(db);
    expect((await repos.exams.get(EX_MA))?.time).toBeNull(); // Import-Inhalt unveraendert

    // Revision ohne Aenderung an der Arbeit (nur Wochen-Metadaten): local bleibt.
    await importWeekPlan(db, plans.kw49r2(), T0);
    expect((await repos.exams.get(EX_MA))?.local).toMatchObject({ time: '07:45', topics: ['Uhrzeiten'] });

    // Revision mit neuer Uhrzeit und neuem Thema: Konflikt, local bleibt.
    const plan = await importWeekPlan(db, kw50r2WithExamChange(), T0);
    expect(plan.conflicts.map((c) => c.kind)).toEqual(['pruefung-geaendert']);
    const [view] = await listExamConflicts(db);
    expect(view?.changes.map((c) => c.field)).toEqual(['time', 'topics']);
    expect(view?.localNote).toContain('07:45');
    expect((await repos.exams.get(EX_MA))?.local?.time).toBe('07:45');

    const resolved = await resolveExamConflict(db, view!.id, 'uebernehmen', o);
    expect(resolved.ok).toBe(true);
    const after = (await repos.exams.get(EX_MA))!;
    expect(after.time).toBe('08:00');
    expect(after.local).toMatchObject({ time: '07:45', topics: ['Uhrzeiten'], notes: 'Geodreieck mitnehmen' });
    expect(effectiveTime(after)).toBe('08:00');
    expect(effectiveTopics(after)).toEqual(['Einmaleins', 'Division mit Rest', 'Geometrie', 'Uhrzeiten']);
    expect(after.weekIds).toEqual([KW49, KW50]);
  });

  it('Uhrzeit aus dem Plan wird nicht überschrieben; eigene Themen für Fall B', async () => {
    await createManualExam(db, { subject: 'Sachunterricht', date: '2026-12-15', title: 'Test Wald', time: '09:00' }, o);
    expect((await setExamLocalAdditions(db, EX_DE, { topics: ['Wörter mit ie', 'Groß und klein'] }, o)).ok).toBe(true);
    expect(effectiveTopics((await createRepositories(db).exams.get(EX_DE))!)).toEqual(['Wörter mit ie', 'Groß und klein']);
    const manual = (await listExams(db)).find((e) => e.source === 'manual')!;
    expect((await addExamTopics(db, manual.id, ['Bäume'], o)).ok).toBe(true);
    expect((await createRepositories(db).exams.get(manual.id))?.topics).toEqual(['Bäume']);
  });
});

describe('Manuelle Klassenarbeit', () => {
  it('anlegen, ändern, löschen (mit Paketen nur nach Bestätigung, entfernt Pakete und deren Einträge)', async () => {
    const created = await createManualExam(db, { subject: 'Englisch', date: '2026-12-10', title: 'Vokabeltest' }, o);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.exam.time).toBeNull();
    const edited = await editManualExam(db, created.exam.id, { time: '10:30', topics: ['Farben'] }, o);
    expect(edited.ok && edited.exam).toMatchObject({ time: '10:30', topics: ['Farben'] });
    expect((await editManualExam(db, EX_MA, { time: '10:30' }, o)).ok).toBe(false);

    const pkg = await estimatedPackage(created.exam.id, 15, 'Farben üben');
    const placed = await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '16:00' }, o);
    expect(placed.ok).toBe(true);
    const ask = await deleteManualExam(db, created.exam.id);
    expect(ask).toMatchObject({ ok: false, needsConfirmation: true, packageCount: 1 });
    const done = await deleteManualExam(db, created.exam.id, { confirmed: true });
    expect(done).toMatchObject({ ok: true, deletedPackageIds: [pkg.id] });
    expect(await db.count('calendarEvents')).toBe(0);
    expect(await db.get('exams', created.exam.id)).toBeUndefined();
    expect((await deleteManualExam(db, EX_MA, { confirmed: true })).ok).toBe(false);
  });
});

describe('Lernpakete', () => {
  it('anlegen aus gewählten Themen, umbenennen, Status, Reihenfolge, nie automatische Pakete', async () => {
    expect(await listExamPackages(db, EX_MA)).toEqual([]); // Import legt keine Lernpakete an
    const none = await createExamPackagesFromTopics(db, EX_MA, [], o);
    expect(none).toEqual({ ok: true, packages: [] });
    const r = await createExamPackagesFromTopics(db, EX_MA, ['Einmaleins', 'Division mit Rest'], o);
    expect(r.ok && r.packages.map((p) => [p.title, p.order, p.estimatedAt])).toEqual([
      ['Einmaleins', 0, null],
      ['Division mit Rest', 1, null],
    ]);
    if (!r.ok) return;
    const [a, b] = r.packages;
    expect((await renameExamPackageService(db, a!.id, 'Einmaleins mit 7', o)).ok).toBe(true);
    expect(await setExamPackageStatusService(db, b!.id, 'geschafft', o)).toMatchObject({ ok: true, pkg: { completedAt: o.clock() } });
    await reorderExamPackagesService(db, EX_MA, [b!.id, a!.id], o);
    expect((await listExamPackages(db, EX_MA)).map((p) => p.title)).toEqual(['Division mit Rest', 'Einmaleins mit 7']);
    expect((await setExamPackageMinutes(db, a!.id, 25, o)).ok).toBe(false);
    expect((await setExamPackageMinutes(db, a!.id, 45, o)).ok).toBe(true);
  });

  it('(16) Einplanen nur mit Schätzung, nie doppelt, im Hort möglich, in der Schule abgelehnt', async () => {
    await db.put('calendarEvents', school(TUESDAY_KW50));
    await db.put('hortContainers', hort(TUESDAY_KW50));
    const r = await createExamPackage(db, EX_MA, { title: 'Mich abfragen lassen' }, o);
    if (!r.ok) throw new Error();
    expect(await scheduleExamPackage(db, r.pkg.id, { date: TUESDAY_KW50, startTime: '14:00' }, o)).toMatchObject({ ok: false, reason: 'needs_estimate' });
    await setExamPackageMinutes(db, r.pkg.id, 30, o);
    expect(await scheduleExamPackage(db, r.pkg.id, { date: TUESDAY_KW50, startTime: '09:00' }, o)).toMatchObject({ ok: false, reason: 'overlaps_exclusive' });
    const inHort = await scheduleExamPackage(db, r.pkg.id, { date: TUESDAY_KW50, startTime: '14:00' }, o);
    expect(inHort).toMatchObject({ ok: true, action: 'placed', event: { hortContainerId: `hort:${TUESDAY_KW50}`, kind: 'lernen', collisionClass: 'aufgabe' } });
    const again = await scheduleExamPackage(db, r.pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    expect(again).toMatchObject({ ok: true, action: 'moved', event: { startTime: '15:00', endTime: '15:30' } });
    const events = await db.getAll('calendarEvents');
    expect(events.filter((e) => e.packageRef?.type === 'examLearningPackage')).toHaveLength(1);
    // Nach der Arbeit nicht
    expect(await moveExamPackageEvent(db, r.pkg.id, { date: '2026-12-14', startTime: '15:00' }, o)).toMatchObject({ ok: false, reason: 'after_exam' });
    // Freizeit: nur nach Rueckfrage
    await db.put('calendarEvents', play('2026-12-09', '15:00', '16:00'));
    expect(await moveExamPackageEvent(db, r.pkg.id, { date: '2026-12-09', startTime: '15:00' }, o)).toMatchObject({ ok: false, needsConfirmation: true });
    expect((await moveExamPackageEvent(db, r.pkg.id, { date: '2026-12-09', startTime: '15:00', confirmed: true }, o)).ok).toBe(true);
  });

  it('Pakete überdecken die Zeitmarke nicht (nur Startfeld belegt)', async () => {
    await setExamLocalAdditions(db, EX_MA, { time: '10:00' }, o);
    const pkg = await estimatedPackage();
    expect(await scheduleExamPackage(db, pkg.id, { date: '2026-12-11', startTime: '09:45' }, o)).toMatchObject({
      ok: false,
      message: expect.stringContaining('beginnt die Arbeit „Mathearbeit“'),
    });
    expect((await scheduleExamPackage(db, pkg.id, { date: '2026-12-11', startTime: '09:30' }, o)).ok).toBe(true);
    // Andere Arbeiten (Diktat) duerfen am Tag der Mathearbeit nach 10:15 vorbereitet werden.
    const de = await estimatedPackage(EX_DE, 15, 'Wörter üben');
    expect((await scheduleExamPackage(db, de.id, { date: '2026-12-11', startTime: '10:15' }, o)).ok).toBe(true);
    expect((await examCalendarItems(db, MONDAY_KW50))[0]).toMatchObject({ kind: 'zeitmarke', time: '10:00', timeSource: 'eigene' });
  });

  it('Status nur am Paket; Zurücklegen; Löschen eingeplanter Pakete nur nach Bestätigung', async () => {
    const pkg = await estimatedPackage();
    const placed = await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    if (!placed.ok) throw new Error();
    await setExamPackageStatusService(db, pkg.id, 'angefangen', o);
    const event = (await db.get('calendarEvents', placed.event.id))!;
    expect(examStatusForEvent(event, await listExamPackages(db, EX_MA))).toBe('angefangen');
    expect(Object.keys(event)).not.toContain('status');
    const info = await loadExamBlockInfo(db);
    expect(info.resolve(event)).toMatchObject({ status: 'angefangen', title: 'Mathearbeit: Einmaleins üben' });

    expect((await unscheduleExamPackage(db, pkg.id, o)).pkg).toMatchObject({ calendarEventId: null, status: 'angefangen' });
    expect(await db.count('calendarEvents')).toBe(0);
    await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    const other = await estimatedPackage(EX_MA, 15, 'Anderes');
    const otherPlaced = await scheduleExamPackage(db, other.id, { date: TODAY, startTime: '16:00' }, o);
    expect(await deleteExamPackage(db, pkg.id)).toMatchObject({ ok: false, needsConfirmation: true });
    expect(await deleteExamPackage(db, pkg.id, { confirmed: true })).toMatchObject({ ok: true });
    const remaining = await db.getAll('calendarEvents');
    expect(remaining.map((e) => e.id)).toEqual([otherPlaced.ok ? otherPlaced.event.id : '']);
    expect(await deleteExamPackage(db, 'gibt-es-nicht')).toMatchObject({ ok: true, deletedEventId: null });
  });

  it('syncExamPackagesWithCalendar: entfernter Eintrag → wieder einzuplanen; Hausaufgaben-Abgleich lässt Lernpakete in Ruhe', async () => {
    const pkg = await estimatedPackage();
    const placed = await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    if (!placed.ok) throw new Error();
    const homeworkReport = await syncPackagesWithCalendar(db, o);
    expect(homeworkReport.orphanEventIds).toEqual([]);
    expect((await db.get('examLearningPackages', pkg.id))?.calendarEventId).toBe(placed.event.id);

    expect(await listUnscheduledExamPackages(db, o)).toEqual([]);
    await db.delete('calendarEvents', placed.event.id); // z. B. im Kalender entfernt
    const groups = await listUnscheduledExamPackages(db, o);
    expect(groups.map((g) => [g.exam.id, g.dateText, g.dayText, g.items.map((i) => [i.pkg.id, i.minutes])])).toEqual([
      [EX_MA, 'Fr 11. Dez', 'in 9 Tagen', [[pkg.id, 30]]],
    ]);
    expect(await syncExamPackagesWithCalendar(db, o)).toMatchObject({ unlinkedPackageIds: [pkg.id] });
    expect((await db.get('examLearningPackages', pkg.id))?.calendarEventId).toBeNull();
    await db.put('calendarEvents', placed.event); // Rueckgaengig
    expect(await syncExamPackagesWithCalendar(db, o)).toMatchObject({ relinkedPackageIds: [pkg.id] });
    // Vergangene Arbeiten erscheinen nicht mehr in der Leiste
    await unscheduleExamPackage(db, pkg.id, o);
    expect(await listUnscheduledExamPackages(db, opts('2026-12-12'))).toEqual([]);
    expect(await listUnscheduledExamPackages(db, { ...opts('2026-12-12'), includePast: true })).toHaveLength(1);
  });
});

describe('Selbsteinschätzung', () => {
  it('überspringbar, speichert nur echte Antworten, nie automatisch ein Folgepaket', async () => {
    const pkg = await estimatedPackage();
    const skipped = await recordSelfAssessment(db, pkg.id, null, o);
    expect(skipped).toMatchObject({ ok: true, recorded: false, offer: null });
    expect((await db.get('examLearningPackages', pkg.id))?.selfAssessments).toBeUndefined();
    const unsure = await recordSelfAssessment(db, pkg.id, 1, o);
    expect(unsure).toMatchObject({ ok: true, recorded: true, offer: { text: 'Möchtest du noch eine Lerneinheit einplanen?' } });
    expect(await db.count('examLearningPackages')).toBe(1);
    expect(await db.count('calendarEvents')).toBe(0);
    expect((await recordSelfAssessment(db, pkg.id, 5, o)).ok && (await db.get('examLearningPackages', pkg.id))?.selfAssessments?.map((s) => s.value)).toEqual([1, 5]);
  });
});

describe('Prüfungsreflexion', () => {
  it('(16) unabhängig vom Paketstatus, ab dem Tag der Arbeit, idempotent, überspringbar', async () => {
    const pkg = await estimatedPackage(); // offen, nie bearbeitet
    const tooEarly = await saveExamReflection(db, EX_MA, { feltPrepared: 3 }, o);
    expect(tooEarly.ok).toBe(false);
    const examDay = opts('2026-12-11');
    expect(await saveExamReflection(db, EX_MA, {}, examDay)).toEqual({ ok: true, saved: false, reflection: null });
    const first = await saveExamReflection(db, EX_MA, { feltPrepared: 3, practicedCameUp: 'teilweise' }, examDay);
    expect(first).toMatchObject({ ok: true, saved: true });
    const second = await saveExamReflection(db, EX_MA, { planHelped: 'ja', feltDuring: 5, helpedOptions: ['kleine-pakete', 'wiederholen'], nextTimeChoice: 'oefter-kurz' }, opts('2026-12-14'));
    expect(second.ok).toBe(true);
    expect(await db.count('examReflections')).toBe(1);
    expect(await getExamReflection(db, EX_MA)).toMatchObject({
      feltPrepared: 3,
      practicedCameUp: 'teilweise',
      planHelped: 'ja',
      feltDuring: 5,
      helpedOptions: ['kleine-pakete', 'wiederholen'],
      nextTimeChoice: 'oefter-kurz',
      date: '2026-12-11',
    });
    expect(await saveExamReflection(db, EX_MA, { planHelped: 'ja' }, opts('2026-12-15'))).toMatchObject({ ok: true, saved: false });
    expect((await db.get('examLearningPackages', pkg.id))?.status).toBe('offen');
    expect((await listExamReflections(db)).map((r) => r.examId)).toEqual([EX_MA]);
    const overview = await loadExamOverview(db, opts('2026-12-14'));
    expect(overview.past[0]).toMatchObject({ reflection: 'vorhanden' });
    expect(overview.reflectionDueIds).toEqual([]);
  });

  it('Rückgriff: ohne Daten leer, danach vorsichtiger Hinweis aus eigenen Angaben', async () => {
    expect(await recallForNewExam(db, { subject: 'Mathematik' })).toEqual([]);
    await saveExamReflection(db, EX_MA, { nextTimeChoice: 'frueher-anfangen', helpedOptions: ['anderes'], helpedOtherText: 'Lernkarten' }, opts('2026-12-12'));
    const hints = await recallForNewExam(db, { subject: 'mathematik' });
    expect(hints.map((h) => h.text)).toEqual([
      'Letztes Mal wolltest du früher anfangen. Möchtest du das dieses Mal ausprobieren?',
      'Letztes Mal hast du gesagt, das hat dir geholfen: „Lernkarten“.',
    ]);
    expect(await recallForNewExam(db, { subject: 'Deutsch' })).toEqual([]);
    expect(await recallForNewExam(db, { excludeExamId: EX_MA })).toEqual([]);
  });
});

describe('Konflikte zu Klassenarbeiten', () => {
  it('Übernehmen überschreibt keine Pakete, keine Planung, keine Reflexion; meldet nur', async () => {
    const pkg = await estimatedPackage();
    const placed = await scheduleExamPackage(db, pkg.id, { date: '2026-12-10', startTime: '15:00' }, o);
    expect(placed.ok).toBe(true);
    await setExamPackageStatusService(db, pkg.id, 'angefangen', o);
    const before = { packages: await db.getAll('examLearningPackages'), events: await db.getAll('calendarEvents') };

    const plan = await importWeekPlan(db, kw50r2WithExamChange({ date: '2026-12-09' }), T0);
    expect(plan.conflicts[0]).toMatchObject({ kind: 'pruefung-geaendert', hasProgress: true, affectedPackageIds: [pkg.id] });
    const [view] = await listExamConflicts(db);
    expect(view?.changes.map((c) => c.text)[0]).toBe('Neues Datum: Mi 9. Dez (vorher Fr 11. Dez)');
    expect(view?.packageNote).toBeTruthy();
    const r = await resolveExamConflict(db, view!.id, 'uebernehmen', o);
    expect(r.ok && r.report.packagesAfterExam).toEqual([pkg.id]);
    expect(r.ok && r.report.message).toContain('nach der Arbeit');
    expect((await db.get('exams', EX_MA))?.date).toBe('2026-12-09');
    expect(await db.getAll('examLearningPackages')).toEqual(before.packages);
    expect(await db.getAll('calendarEvents')).toEqual(before.events);
    expect(await listExamConflicts(db)).toEqual([]);
  });

  it('Beibehalten lässt die Arbeit unverändert; Entfernt + Ausblenden behält Pakete', async () => {
    await importWeekPlan(db, kw50r2WithExamChange(), T0);
    const [changed] = await listExamConflicts(db);
    await resolveExamConflict(db, changed!.id, 'beibehalten', o);
    expect((await db.get('exams', EX_MA))?.time).toBeNull();

    const pkg = await estimatedPackage(EX_DE, 15, 'Wörter üben');
    await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    const withoutDiktat = plans.kw50r1();
    withoutDiktat.revision = 3;
    withoutDiktat.exams = withoutDiktat.exams.filter((e) => e.id !== EX_DE);
    await importWeekPlan(db, withoutDiktat, T0);
    const removed = (await listExamConflicts(db)).find((v) => v.kind === 'pruefung-entfernt');
    expect(removed?.heading).toBe('Die Arbeit „Diktat“ steht nicht mehr im Wochenplan.');
    const r = await resolveExamConflict(db, removed!.id, 'uebernehmen', o);
    expect(r.ok && r.report.packagesOfWithdrawnExam).toEqual([pkg.id]);
    expect((await listExams(db)).map((e) => e.id)).toEqual([EX_MA]);
    expect(await db.get('examLearningPackages', pkg.id)).toBeDefined();
    expect(await db.count('calendarEvents')).toBe(1);
  });
});

describe('Sicherung und Alt-Daten', () => {
  it('Backup-Round-Trip mit neuen Feldern', async () => {
    await setExamLocalAdditions(db, EX_MA, { time: '08:30', topics: ['Uhrzeiten'] }, o);
    const pkg = await estimatedPackage();
    await recordSelfAssessment(db, pkg.id, 3, o);
    await scheduleExamPackage(db, pkg.id, { date: TODAY, startTime: '15:00' }, o);
    await saveExamReflection(db, EX_MA, { feltDuring: 1, helpedOptions: ['pausen'], nextTimeChoice: 'mehr-nachfragen' }, opts('2026-12-11'));
    const backup = JSON.parse(JSON.stringify(await exportAll(db, T0)));
    expect(validateBackup(backup).ok).toBe(true);

    const other = await freshDb();
    expect((await importAll(other, backup)).ok).toBe(true);
    expect(await other.get('exams', EX_MA)).toEqual(await db.get('exams', EX_MA));
    expect(await other.get('examLearningPackages', pkg.id)).toEqual(await db.get('examLearningPackages', pkg.id));
    expect(await other.getAll('examReflections')).toEqual(await db.getAll('examReflections'));
    expect((await other.get('examLearningPackages', pkg.id))?.selfAssessments).toEqual([{ value: 3, at: o.clock() }]);
  });

  it('Alt-Daten ohne neue Felder bleiben gültig und nutzbar', async () => {
    const old = makeExamPackage('alt-paket', EX_MA); // ohne estimatedAt/selfAssessments
    const oldReflection: ExamReflection = {
      id: 'reflexion:alt',
      schemaVersion: SCHEMA_VERSIONS.examReflection,
      createdAt: T0,
      updatedAt: T0,
      examId: EX_DE,
      date: '2026-12-16',
      feltPrepared: 4,
      whatHelped: 'Üben mit Karten',
      nextTime: null,
    };
    await db.put('examLearningPackages', old);
    await db.put('examReflections', oldReflection);
    const backup = JSON.parse(JSON.stringify(await exportAll(db, T0)));
    expect(validateBackup(backup).ok).toBe(true);
    const other = await freshDb();
    expect((await importAll(other, backup)).ok).toBe(true);

    expect((await scheduleExamPackage(other, old.id, { date: TODAY, startTime: '15:00' }, o)).ok).toBe(true); // gilt als eingeschaetzt
    const saved = await saveExamReflection(other, EX_DE, { nextTimeChoice: 'genauso' }, opts('2026-12-17'));
    expect(saved.ok && saved.reflection).toMatchObject({ id: 'reflexion:alt', feltPrepared: 4, whatHelped: 'Üben mit Karten', nextTimeChoice: 'genauso' });
    expect(await other.count('examReflections')).toBe(1);
    expect(effectiveTime((await other.get('exams', EX_MA))!)).toBeNull();
  });
});
