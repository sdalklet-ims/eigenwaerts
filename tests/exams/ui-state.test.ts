// Zustandslogik der Klassenarbeiten-Oberflaeche (Phase 5, Stufe 2): Lernpakete im
// gemeinsamen Rueckgaengig-Verlauf, Abgleich nach Speichern/Rueckgaengig, Zeitmarken in der
// Pruefung normaler Eintraege und der Hausaufgabenpakete, Ansichtsdaten. Alles Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { importWeekPlan, type EigenwaertsDatabase } from '../../src/storage';
import { CalendarController, HISTORY_CONFLICT_MESSAGE } from '../../src/features/calendar/state/controller';
import { checkExamMarks, mayCoverExamMark } from '../../src/features/calendar/state/examMarks';
import { diffPackageSnapshots, loadWeekData, readPackageSnapshot, resolvePackageWrite } from '../../src/features/calendar/state/persistence';
import { syncAllPackagesWithCalendar } from '../../src/features/calendar/state/sync';
import { buildWeekView, packagePlacementItems, placementItems, toGridBlocks } from '../../src/features/calendar/state/weekData';
import { createExamPackage, createManualExam, loadExamBlockInfo, scheduleExamPackage, setExamPackageMinutes } from '../../src/features/exams/services';
import { examActions } from '../../src/features/exams/state/actions';
import { loadExamPlanning, loadExamsTab } from '../../src/features/exams/state/data';
import { EXAM_FREE_TIME_QUESTION, examPackageFlow } from '../../src/features/exams/state/flow';
import { examPackagesInWeek, examTimeLabel, examWeekProgressText, mondaysBetween } from '../../src/features/exams/state/view';
import { examConflictDetail } from '../../src/features/exams/ExamsScreen';
import { answerText, answersOf } from '../../src/features/exams/ui/ReflectionSheet';
import { addDaysIso } from '../../src/features/calendar/components/format';
import { ensureDefaultPackages, ensureSubjects, schedulePackage, setPackageMinutes } from '../../src/features/homework/services';
import { canPlace } from '../../src/features/calendar/logic';
import { SCHEMA_VERSIONS, type CalendarEvent, type ExamLearningPackage } from '../../src/types';
import { EX_MA, MONDAY_KW49, MONDAY_KW50, T0, TODAY, TUESDAY_KW50, counterIds, hort, kw50r2WithExamChange, opts, school } from './fixtures';

let db: EigenwaertsDatabase;
let controller: CalendarController;
let actions: ReturnType<typeof examActions>;
let o: ReturnType<typeof opts>;

async function makeController() {
  const c = new CalendarController(db, {
    clock: () => T0,
    makeId: counterIds(),
    today: () => TODAY,
    afterPersist: () => syncAllPackagesWithCalendar(db),
  });
  await c.init();
  return c;
}

async function examPackage(title = 'Einmaleins üben', minutes: number | null = 30): Promise<ExamLearningPackage> {
  const r = await createExamPackage(db, EX_MA, { title, ...(minutes ? { plannedMinutes: minutes } : {}) }, o);
  if (!r.ok) throw new Error(r.message);
  return r.pkg;
}

beforeEach(async () => {
  o = opts();
  db = await freshDb();
  await importWeekPlan(db, plans.kw49r1(), T0);
  await importWeekPlan(db, plans.kw50r1(), T0);
  controller = await makeController();
  actions = examActions(db, controller);
});

describe('Lernpakete im Rückgängig-Verlauf des Kalenders', () => {
  it('Einplanen ist ein Schritt mit der Change-Art examLearningPackages; Rückgängig/Wiederholen', async () => {
    const pkg = await examPackage();
    const r = await actions.schedule(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '15:00' });
    expect(r.ok).toBe(true);
    expect(controller.getState().undoLabel).toBe('„Einmaleins üben“ eingeplant');
    const eventId = (await db.get('examLearningPackages', pkg.id))!.calendarEventId!;
    expect(eventId).toBeTruthy();

    expect((await controller.undoStep())?.ok).toBe(true);
    expect(await db.get('calendarEvents', eventId)).toBeUndefined();
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBeNull();

    expect((await controller.redoStep())?.ok).toBe(true);
    expect((await db.get('calendarEvents', eventId))?.packageRef).toEqual({ type: 'examLearningPackage', id: pkg.id });
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBe(eventId);
  });

  it('Verschieben, Herausnehmen und Schätzung sind Schritte; der Status bleibt beim Rückgängig erhalten', async () => {
    const pkg = await examPackage();
    await actions.schedule(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '15:00' });
    await actions.move(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '16:00' });
    expect(controller.getState().undoLabel).toBe('„Einmaleins üben“ verschoben');
    await actions.setStatus(pkg.id, 'angefangen'); // kein Planungsschritt
    expect(controller.getState().undoLabel).toBe('„Einmaleins üben“ verschoben');
    await actions.setMinutes(pkg.id, pkg.title, 45);
    const ev = (await db.get('calendarEvents', (await db.get('examLearningPackages', pkg.id))!.calendarEventId!))!;
    expect([ev.startTime, ev.endTime]).toEqual(['16:00', '16:45']);

    await controller.undoStep(); // Schaetzung zurueck
    const afterUndo = (await db.get('examLearningPackages', pkg.id))!;
    expect(afterUndo.plannedMinutes).toBe(30);
    expect(afterUndo.status).toBe('angefangen');
    expect((await db.get('calendarEvents', ev.id))!.endTime).toBe('16:30');

    await controller.undoStep(); // Verschieben zurueck
    expect((await db.get('calendarEvents', ev.id))!.startTime).toBe('15:00');

    await actions.unschedule(pkg.id, pkg.title);
    expect(controller.getState().undoLabel).toBe('„Einmaleins üben“ zurück zu „Noch einzuplanen“');
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBeNull();
    await controller.undoStep();
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBe(ev.id);
    expect((await db.get('examLearningPackages', pkg.id))!.status).toBe('angefangen');
  });

  it('abgelehnte Schritte (nach der Arbeit, ohne Schätzung) landen nicht im Verlauf', async () => {
    const pkg = await examPackage('Ohne Schätzung', null);
    const r1 = await actions.schedule(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '15:00' });
    expect(r1.ok).toBe(false);
    const done = await examPackage();
    const r2 = await actions.schedule(done.id, done.title, { date: '2026-12-14', startTime: '15:00' });
    expect(r2.ok === false && r2.reason).toBe('after_exam');
    expect(controller.getState().canUndo).toBe(false);
  });

  it('gelöschtes Lernpaket: Rückgängig überschreibt nichts und leert den Verlauf freundlich', async () => {
    const pkg = await examPackage();
    await actions.schedule(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '15:00' });
    await actions.deletePackage(pkg.id, true);
    const r = await controller.undoStep();
    expect(r).toEqual({ ok: false, message: HISTORY_CONFLICT_MESSAGE });
    expect(await db.get('examLearningPackages', pkg.id)).toBeUndefined();
    expect(controller.getState().canUndo).toBe(false);
  });

  it('Hausaufgaben- und Lernpaket-Schritte teilen sich einen Verlauf (Reihenfolge bleibt)', async () => {
    await ensureSubjects(db, o);
    await ensureDefaultPackages(db, '2026-KW50', o);
    const hw = (await db.getAll('assignmentPackages')).find((p) => p.weekId === '2026-KW50')!;
    await setPackageMinutes(db, hw.id, 30, o);
    const pkg = await examPackage();
    await controller.record('Hausaufgabe eingeplant', () => schedulePackage(db, hw.id, { date: TUESDAY_KW50, startTime: '14:00' }), { isOk: (r) => r.ok });
    await actions.schedule(pkg.id, pkg.title, { date: TUESDAY_KW50, startTime: '15:00' });
    expect((await controller.undoStep())?.ok && controller.getState().undoLabel).toBe('Hausaufgabe eingeplant');
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBeNull();
    expect((await db.get('assignmentPackages', hw.id))!.calendarEventId).not.toBeNull();
  });
});

describe('Abgleich nach jeder Änderung (afterPersist)', () => {
  it('wird der Eintrag eines Lernpakets über den Kalender entfernt, ist es wieder „noch einzuplanen“', async () => {
    const pkg = await examPackage();
    await scheduleExamPackage(db, pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    const eventId = (await db.get('examLearningPackages', pkg.id))!.calendarEventId!;
    await controller.goToWeek(MONDAY_KW50);
    const plan = controller.planRemove(eventId);
    expect(plan.status).toBe('ready');
    if (plan.status !== 'ready') return;
    await controller.commit(plan.step);
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBeNull();
    // Rueckgaengig holt den Eintrag zurueck – der Abgleich verbindet ihn wieder.
    await controller.undoStep();
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBe(eventId);
  });

  it('readPackageSnapshot/diffPackageSnapshots erfassen Lernpakete; resolvePackageWrite gilt für beide Arten', async () => {
    const before = await readPackageSnapshot(db);
    const pkg = await examPackage();
    const after = await readPackageSnapshot(db);
    const changes = diffPackageSnapshots(before, after);
    expect(changes).toEqual([{ store: 'examLearningPackages', id: pkg.id, before: null, after: pkg }]);
    // Ohne examPackages (aeltere Aufrufer) wird nichts gemeldet.
    expect(diffPackageSnapshots({ packages: [], events: [] }, { packages: [], events: [] })).toEqual([]);
    const moved = { ...pkg, calendarEventId: 'termin:x' };
    expect(resolvePackageWrite({ before: pkg, after: moved }, 'backward', { ...moved, status: 'geschafft' })).toMatchObject({
      calendarEventId: null,
      status: 'geschafft',
    });
  });
});

describe('Zeitmarken der Klassenarbeiten in der Prüfung', () => {
  async function examWithTime() {
    const r = await createManualExam(db, { subject: 'Sachunterricht', date: TUESDAY_KW50, time: '14:00', title: 'Sachkundetest' }, o);
    if (!r.ok) throw new Error(r.message);
    return r.exam;
  }

  it('loadWeekData liest die Startfelder der Woche; Pakete prüfen sie (packagePlacementItems), placementItems nicht', async () => {
    const exam = await examWithTime();
    const data = await loadWeekData(db, MONDAY_KW50);
    expect(data.marks).toEqual([expect.objectContaining({ date: TUESDAY_KW50, startTime: '14:00', endTime: '14:15', collisionClass: 'exklusiv' })]);
    const view = buildWeekView(data);
    expect(placementItems(view).some((i) => i.id.includes(exam.id))).toBe(false);
    expect(packagePlacementItems(view).some((i) => i.id.includes(exam.id))).toBe(true);
    expect((await loadWeekData(db, MONDAY_KW49)).marks).toEqual([]);
  });

  it('Hausaufgabenpakete können die Zeitmarke nicht überdecken (freundliche Ablehnung)', async () => {
    await examWithTime();
    await ensureSubjects(db, o);
    await ensureDefaultPackages(db, '2026-KW50', o);
    const hw = (await db.getAll('assignmentPackages')).find((p) => p.weekId === '2026-KW50')!;
    await setPackageMinutes(db, hw.id, 30, o);
    const r = await schedulePackage(db, hw.id, { date: TUESDAY_KW50, startTime: '13:45' }, o);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Sachkundetest/);
    expect((await schedulePackage(db, hw.id, { date: TUESDAY_KW50, startTime: '14:15' }, o)).ok).toBe(true);
  });

  it('normale Einträge: Schule und Hort dürfen die Marke enthalten, Lernzeit/Freizeit/Sport nicht', async () => {
    await examWithTime();
    await controller.goToWeek(MONDAY_KW50);
    const create = (kind: 'lernen' | 'spielen' | 'schule' | 'hort' | 'sport') =>
      controller.planCreate({ title: '', kind, date: TUESDAY_KW50, startTime: '13:30', endTime: '14:30', repeat: false }, kind);
    expect(create('lernen').status).toBe('rejected');
    const play = create('spielen');
    expect(play.status === 'rejected' && play.message).toMatch(/beginnt die Arbeit „Sachkundetest“/);
    expect(create('sport').status).toBe('rejected');
    expect(create('schule').status).toBe('ready');
    expect(create('hort').status).toBe('ready');
    // Daneben ist alles frei.
    expect(controller.planCreate({ title: '', kind: 'lernen', date: TUESDAY_KW50, startTime: '14:15', endTime: '15:00', repeat: false }, 'x').status).toBe('ready');
    expect(controller.planCreate({ title: '', kind: 'lernen', date: TUESDAY_KW50, startTime: '13:30', endTime: '14:30', repeat: true }, 'x').status).toBe('rejected');
  });

  it('checkExamMarks: nur bei sonst erlaubten Kandidaten, nur gleicher Tag und echte Überlappung', () => {
    const mark = { id: 'pruefung-marke:x', date: TUESDAY_KW50, startTime: '14:00', endTime: '14:15', collisionClass: 'exklusiv' as const, title: 'Test' };
    const ok = { ok: true as const, needsConfirmation: false as const };
    const c = (start: string, end: string, date = TUESDAY_KW50) => ({ date, startTime: start, endTime: end });
    expect(checkExamMarks(ok, c('13:00', '14:00'), 'lernen', 'aufgabe', [mark]).ok).toBe(true);
    expect(checkExamMarks(ok, c('14:15', '15:00'), 'lernen', 'aufgabe', [mark]).ok).toBe(true);
    expect(checkExamMarks(ok, c('14:00', '14:15', MONDAY_KW50), 'lernen', 'aufgabe', [mark]).ok).toBe(true);
    expect(checkExamMarks(ok, c('13:45', '14:15'), 'freizeit', 'flexibel', [mark]).ok).toBe(false);
    expect(mayCoverExamMark('schule', 'exklusiv')).toBe(true);
    expect(mayCoverExamMark('hort', 'rahmen')).toBe(true);
    expect(mayCoverExamMark('sport', 'exklusiv')).toBe(false);
    const rejected = canPlace({ ...mark, id: 'a', collisionClass: 'aufgabe' }, [{ ...mark, id: 'b' }], { startMinutes: 420, endMinutes: 1200 });
    expect(checkExamMarks(rejected, c('14:00', '14:15'), 'lernen', 'aufgabe', [mark])).toBe(rejected);
  });
});

describe('Ansichtsdaten', () => {
  it('Kalender: Lernpaket-Blöcke über loadExamBlockInfo ohne Griffe, Fachfarbe, Status vom Paket', async () => {
    await ensureSubjects(db, o);
    const pkg = await examPackage();
    await scheduleExamPackage(db, pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    await actions.setStatus(pkg.id, 'angefangen');
    const view = buildWeekView(await loadWeekData(db, MONDAY_KW50));
    const block = await loadExamBlockInfo(db);
    const blocks = toGridBlocks(view, (e) => block.resolve(e));
    const b = blocks.find((x) => x.packageId === pkg.id)!;
    expect(b).toMatchObject({ title: 'Mathearbeit: Einmaleins üben', status: 'angefangen', resizable: false, kind: 'lernen' });
    expect(b.colorVar).toMatch(/^--color-/);
  });

  it('loadExamPlanning: Tageshinweis ohne erfundene Uhrzeit, Leiste wochenübergreifend, Fortschritt nur gezählt', async () => {
    const pkg = await examPackage();
    await examPackage('Abfragen lassen', null);
    let planning = await loadExamPlanning(db, MONDAY_KW50, TODAY);
    const hint = planning.items.find((i) => i.examId === EX_MA)!;
    expect(hint).toMatchObject({ kind: 'tageshinweis', time: null, dayIndex: 4 });
    expect(planning.unscheduledCount).toBe(2);
    expect(planning.unscheduled[0]!.dayText).toBe('in 9 Tagen');
    await scheduleExamPackage(db, pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    planning = await loadExamPlanning(db, MONDAY_KW50, TODAY);
    expect(planning.unscheduledCount).toBe(1);
    const dates = Array.from({ length: 7 }, (_, i) => addDaysIso(MONDAY_KW50, i)!);
    const inWeek = examPackagesInWeek(planning.infos, planning.events, dates);
    expect(inWeek.map((p) => p.id)).toEqual([pkg.id]);
    expect(examWeekProgressText(inWeek)).toBe('Für Klassenarbeiten: 0 von 1 Lernpaket geschafft');
    expect(examWeekProgressText([])).toBeNull();
    expect(examPackagesInWeek(planning.infos, planning.events, [MONDAY_KW49])).toEqual([]);
  });

  it('loadExamsTab: kommend aufsteigend, Pakete mit Termin, Uhrzeit nie erfunden; Konflikttext ohne Revision', async () => {
    const pkg = await examPackage();
    await scheduleExamPackage(db, pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    await importWeekPlan(db, kw50r2WithExamChange(), T0);
    const tab = await loadExamsTab(db, TODAY);
    expect(tab.overview.upcoming.map((i) => i.exam.id)).toEqual([EX_MA, 'EX-2026-12-16-DE']);
    const view = tab.views.get(EX_MA)!;
    expect(view.timeLabel).toBeNull();
    expect(view.packages[0]).toMatchObject({ title: 'Einmaleins üben', scheduledLabel: 'Di 8. Dez, 15:00', plannedMinutes: 30 });
    expect(view.progressText).toBe('0 von 1 Lernpaket geschafft');
    expect(tab.conflicts).toHaveLength(1);
    const text = examConflictDetail(tab.conflicts[0]!);
    expect(text).toMatch(/Neue Uhrzeit: 08:00 Uhr/);
    expect(text).toMatch(/Deine Lernpakete und deine Planung bleiben/);
    expect(text).not.toMatch(/Revision|KW/);
    expect(examTimeLabel({ time: '08:30', timeSource: 'eigene' })).toBe('08:30 Uhr (selbst eingetragen)');
  });

  it('Rückblick-Ansicht zeigt nur eigene Antworten, „Nicht beantwortet“ bleibt leer (null)', () => {
    const a = answersOf({
      id: 'r',
      schemaVersion: SCHEMA_VERSIONS.examReflection,
      createdAt: T0,
      updatedAt: T0,
      examId: EX_MA,
      date: TODAY,
      feltPrepared: 4,
      whatHelped: null,
      nextTime: null,
      helpedOptions: ['wiederholen', 'anderes'],
      helpedOtherText: 'Karteikarten',
      nextTimeChoice: null,
    });
    expect(answerText('feltPrepared', a)).toBe('😊 Gut vorbereitet');
    expect(answerText('helpedOptions', a)).toBe('Wiederholen, Etwas anderes: „Karteikarten“');
    expect(answerText('nextTimeChoice', a)).toBeNull();
    expect(answerText('planHelped', a)).toBeNull();
  });

  it('mondaysBetween liefert die Wochen bis zur Arbeit (mindestens eine)', () => {
    expect(mondaysBetween(MONDAY_KW49, MONDAY_KW50, addDaysIso)).toEqual([MONDAY_KW49, MONDAY_KW50]);
    expect(mondaysBetween(MONDAY_KW50, MONDAY_KW49, addDaysIso)).toEqual([MONDAY_KW50]);
  });
});

describe('Abläufe mit Rückfragen (examPackageFlow)', () => {
  it('geplante Freizeit: erst fragen; Nein lässt alles, wie es ist; Ja plant ein', async () => {
    const pkg = await examPackage();
    const spielen: CalendarEvent = { ...school(TUESDAY_KW50, '15:00', '16:00'), id: 'termin:spielen', title: 'Spielen', kind: 'spielen', collisionClass: 'flexibel' };
    await db.put('calendarEvents', spielen);
    const info = (await loadExamPlanning(db, MONDAY_KW50, TODAY)).infos.get(pkg.id)!;
    const asked: string[] = [];
    let answer = 'no';
    const flow = examPackageFlow(actions, async (spec) => {
      asked.push(spec.title);
      return answer;
    });
    expect(await flow.schedule(info, TUESDAY_KW50, '15:00')).toEqual({ ok: false, message: null });
    expect(asked).toEqual([EXAM_FREE_TIME_QUESTION]);
    expect(EXAM_FREE_TIME_QUESTION).toMatch(/das Lernpaket/);
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).toBeNull();
    answer = 'yes';
    expect((await flow.schedule(info, TUESDAY_KW50, '15:00')).ok).toBe(true);
    expect((await db.get('examLearningPackages', pkg.id))!.calendarEventId).not.toBeNull();
  });

  it('im Hort ok, in der Schule abgelehnt; Löschen eines eingeplanten Pakets nur nach Rückfrage', async () => {
    await db.put('calendarEvents', school(TUESDAY_KW50));
    await db.put('hortContainers', hort(TUESDAY_KW50));
    const pkg = await examPackage();
    const info = (await loadExamPlanning(db, MONDAY_KW50, TODAY)).infos.get(pkg.id)!;
    let answer = 'no';
    const flow = examPackageFlow(actions, async () => answer);
    const inSchool = await flow.schedule(info, TUESDAY_KW50, '10:00');
    expect(inSchool.ok).toBe(false);
    expect(inSchool.message).toMatch(/Schule/);
    expect((await flow.schedule(info, TUESDAY_KW50, '14:00')).ok).toBe(true);
    expect((await db.get('calendarEvents', (await db.get('examLearningPackages', pkg.id))!.calendarEventId!))!.hortContainerId).toBe(`hort:${TUESDAY_KW50}`);
    expect((await flow.remove(info)).ok).toBe(false);
    expect(await db.get('examLearningPackages', pkg.id)).toBeDefined();
    answer = 'yes';
    expect((await flow.remove(info)).ok).toBe(true);
    expect(await db.get('examLearningPackages', pkg.id)).toBeUndefined();
  });

  it('Selbsteinschätzung: Überspringen speichert nichts; 😐 bringt nur ein Angebot, kein neues Paket', async () => {
    const pkg = await examPackage();
    const info = (await loadExamPlanning(db, MONDAY_KW50, TODAY)).infos.get(pkg.id)!;
    const flow = examPackageFlow(actions, async () => 'no');
    await flow.setStatus(info, 'geschafft');
    expect((await flow.selfAssessment(info, null)).offer).toBeNull();
    expect((await db.get('examLearningPackages', pkg.id))!.selfAssessments ?? []).toEqual([]);
    const r = await flow.selfAssessment(info, 3);
    expect(r.offer?.text).toBe('Möchtest du noch eine Lerneinheit einplanen?');
    expect((await db.get('examLearningPackages', pkg.id))!.selfAssessments).toHaveLength(1);
    expect(await db.count('examLearningPackages')).toBe(1);
    expect((await flow.selfAssessment(info, 5)).offer).toBeNull();
  });

  it('Schätzung eines eingeplanten Pakets passt den Eintrag an (oder lehnt freundlich ab)', async () => {
    const pkg = await examPackage();
    await scheduleExamPackage(db, pkg.id, { date: TUESDAY_KW50, startTime: '15:00' }, o);
    await db.put('calendarEvents', { ...school(TUESDAY_KW50, '15:45', '16:30'), id: 'termin:sport', title: 'Sport', kind: 'sport' });
    const r = await setExamPackageMinutes(db, pkg.id, 60, o);
    expect(r.ok).toBe(false);
    expect((await db.get('examLearningPackages', pkg.id))!.plannedMinutes).toBe(30);
  });
});
