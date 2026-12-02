// Zustandslogik der Aufgaben-Oberflaeche (Stufe 2): gemeinsamer Verlauf mit dem Kalender,
// feldweises Rueckgaengig bei Paketen, Abgleich, Ablaeufe mit Rueckfragen, Ansichtsdaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { createRepositories, importWeekPlan, type EigenwaertsDatabase } from '../../src/storage';
import { CalendarController, HISTORY_CONFLICT_MESSAGE } from '../../src/features/calendar/state/controller';
import { diffPackageSnapshots, resolvePackageWrite, StepConflictError } from '../../src/features/calendar/state/persistence';
import { toGridBlocks } from '../../src/features/calendar/state/weekData';
import { ensureDefaultPackages, ensureSubjects, syncPackagesWithCalendar } from '../../src/features/homework/services';
import { homeworkActions } from '../../src/features/homework/state/actions';
import { loadHomeworkWeek } from '../../src/features/homework/state/data';
import { FREE_TIME_QUESTION, packageFlow } from '../../src/features/homework/state/flow';
import { buildUnscheduledGroups, dueLabel, lockedCuts, packageLabel, progressSymbol } from '../../src/features/homework/state/view';
import { conflictDetail } from '../../src/features/homework/HomeworkScreen';
import { SCHEMA_VERSIONS, type CalendarEvent } from '../../src/types';
import { T0, WEDNESDAY, WEEK, assignment, counterIds, pkgOf, serviceOptions } from './fixtures';

const MA01 = '2026-KW49:2026-KW49-MA-01';
const DE01 = '2026-KW49:2026-KW49-DE-01';
const PKG = `paket:${MA01}`;
const PKG_DE = `paket:${DE01}`;

let db: EigenwaertsDatabase;
let repos: ReturnType<typeof createRepositories>;
let controller: CalendarController;
let actions: ReturnType<typeof homeworkActions>;

async function makeController() {
  const c = new CalendarController(db, {
    clock: () => T0,
    makeId: counterIds(),
    today: () => WEDNESDAY,
    afterPersist: () => syncPackagesWithCalendar(db),
  });
  await c.init();
  return c;
}

beforeEach(async () => {
  db = await freshDb();
  repos = createRepositories(db);
  const opts = serviceOptions();
  await importWeekPlan(db, plans.kw49r1(), T0);
  await ensureSubjects(db, opts);
  await ensureDefaultPackages(db, WEEK, opts);
  controller = await makeController();
  actions = homeworkActions(db, controller);
});

function spielen(start: string, end: string): CalendarEvent {
  return {
    id: 'termin:spielen',
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: T0,
    updatedAt: T0,
    title: 'Spielen',
    kind: 'spielen',
    collisionClass: 'flexibel',
    date: WEDNESDAY,
    startTime: start,
    endTime: end,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
  };
}

describe('Paket-Schritte im Rückgängig-Verlauf des Kalenders', () => {
  it('Einplanen ist ein Schritt: Rückgängig nimmt Eintrag und Verknüpfung zurück, Wiederholen stellt beides her', async () => {
    await actions.setMinutes(PKG, 'Mathematik S. 24–27', 30);
    const r = await actions.schedule(PKG, 'Mathematik S. 24–27', { date: WEDNESDAY, startTime: '15:00' });
    expect(r.ok).toBe(true);
    expect(controller.getState().undoLabel).toBe('„Mathematik S. 24–27“ eingeplant');
    const eventId = (await repos.assignmentPackages.get(PKG))!.calendarEventId!;
    expect(controller.getState().view.entries.get(eventId)?.event?.packageRef).toEqual({ type: 'assignmentPackage', id: PKG });

    expect((await controller.undoStep())?.ok).toBe(true);
    expect(await repos.calendarEvents.get(eventId)).toBeUndefined();
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).toBeNull();
    expect((await repos.assignmentPackages.get(PKG))!.plannedMinutes).toBe(30); // Schaetzung ist ein eigener Schritt

    expect(await controller.redo()).toBe('„Mathematik S. 24–27“ eingeplant');
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).toBe(eventId);
    expect((await repos.calendarEvents.get(eventId))?.startTime).toBe('15:00');
  });

  it('ein später gesetzter Status geht beim Rückgängig nicht verloren (feldweise)', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    const revision = controller.getState().revision;
    await actions.setStatus(PKG, 'geschafft'); // nicht im Verlauf
    expect(controller.getState().revision).toBe(revision + 1);
    expect(controller.getState().undoLabel).toBe('„M“ eingeplant');
    await controller.undo();
    const pkg = await repos.assignmentPackages.get(PKG);
    expect(pkg?.calendarEventId).toBeNull();
    expect(pkg?.status).toBe('geschafft');
  });

  it('Schere im Verlauf: Rückgängig fügt wieder zusammen, keine Seite geht verloren', async () => {
    expect((await actions.cut(MA01, 25)).ok).toBe(true);
    expect(controller.getState().undoLabel).toBe('Geteilt: S. 24–25 und S. 26–27');
    expect((await repos.assignmentPackages.listByAssignment(MA01)).length).toBe(2);
    await controller.undo();
    const list = await repos.assignmentPackages.listByAssignment(MA01);
    expect(list.map((p) => p.pages)).toEqual([[24, 25, 26, 27]]);
    expect(list[0]?.id).toBe(PKG);
    await controller.redo();
    expect((await repos.assignmentPackages.listByAssignment(MA01)).map((p) => p.pages).sort()).toEqual([[24, 25], [26, 27]]);
  });

  it('wurde am abgeschnittenen Paket weitergearbeitet, lässt sich der Schnitt nicht mehr zurücknehmen – nichts wird überschrieben', async () => {
    await actions.cut(MA01, 25);
    const back = (await repos.assignmentPackages.listByAssignment(MA01)).find((p) => p.id !== PKG)!;
    await actions.setStatus(back.id, 'angefangen');
    const r = await controller.undoStep();
    expect(r).toEqual({ ok: false, message: HISTORY_CONFLICT_MESSAGE });
    expect(controller.getState().canUndo).toBe(false);
    const list = await repos.assignmentPackages.listByAssignment(MA01);
    expect(list.length).toBe(2);
    expect(list.find((p) => p.id === back.id)?.status).toBe('angefangen');
  });

  it('Kalenderschritte und Paketschritte teilen einen Verlauf', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    const created = controller.planCreate(
      { title: 'Lesen', kind: 'lernen', date: WEDNESDAY, startTime: '17:00', endTime: '17:30', repeat: false },
      'Lernzeit',
    );
    expect(created.status).toBe('ready');
    if (created.status === 'ready') await controller.commit(created.step);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    expect(await controller.undo()).toBe('„M“ eingeplant');
    expect(await controller.undo()).toBe('„Lesen“ eingetragen');
    expect(await controller.undo()).toBe('Zeit für „M“ geändert');
    expect((await repos.assignmentPackages.get(PKG))!.estimatedAt).toBeNull();
  });

  it('abgelehnte Schritte landen nicht im Verlauf', async () => {
    const r = await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe('needs_estimate');
    expect(controller.getState().canUndo).toBe(false);
  });

  it('Rückgängig eines Kalenderschritts, der einen Paket-Eintrag entfernt hat, gleicht das Paket wieder ab', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    const eventId = (await repos.assignmentPackages.get(PKG))!.calendarEventId!;
    // z. B. ein Kalenderschritt, der den Eintrag entfernt
    const plan = controller.planRemove(eventId);
    expect(plan.status).toBe('ready');
    if (plan.status === 'ready') await controller.commit(plan.step);
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).toBeNull(); // Abgleich nach dem Schritt
    await controller.undo();
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).toBe(eventId); // wieder verbunden
  });
});

describe('feldweises Schreiben von Paketen (resolvePackageWrite)', () => {
  const a = assignment(MA01, [24, 25]);
  const before = pkgOf(a, 'p1', [24, 25]);
  const after = { ...before, calendarEventId: 'termin:1', updatedAt: 'x' };

  it('setzt nur die Felder, die der Schritt geändert hat', () => {
    const current = { ...before, status: 'geschafft' as const };
    expect(resolvePackageWrite({ before, after }, 'backward', { ...current, calendarEventId: 'termin:1' })).toMatchObject({
      status: 'geschafft',
      calendarEventId: null,
    });
  });

  it('Entfernen nur ohne Fortschritt; Anlegen nur, wenn nichts anderes da ist', () => {
    expect(resolvePackageWrite({ before: null, after: before }, 'backward', before)).toBeNull();
    expect(() => resolvePackageWrite({ before: null, after: before }, 'backward', { ...before, status: 'angefangen' })).toThrow(StepConflictError);
    expect(resolvePackageWrite({ before, after: null }, 'backward', undefined)).toEqual(before);
    expect(() => resolvePackageWrite({ before: null, after: before }, 'forward', { ...before, pages: [1] })).toThrow(StepConflictError);
    expect(resolvePackageWrite({ before, after: null }, 'forward', undefined)).toBeUndefined();
  });

  it('diffPackageSnapshots meldet nur geänderte Datensätze', () => {
    const changes = diffPackageSnapshots({ packages: [before], events: [] }, { packages: [after], events: [] });
    expect(changes).toEqual([{ store: 'assignmentPackages', id: 'p1', before, after }]);
    expect(diffPackageSnapshots({ packages: [before], events: [] }, { packages: [{ ...before }], events: [] })).toEqual([]);
  });
});

describe('Abläufe mit Rückfragen (packageFlow)', () => {
  it('geplante Freizeit: erst Ja/Nein, bei Nein bleibt alles', async () => {
    await repos.calendarEvents.put(spielen('15:00', '17:00'));
    await controller.thisWeek();
    await actions.setMinutes(PKG, 'M', 30);
    const asked: string[] = [];
    const flowNo = packageFlow(actions, async (spec) => {
      asked.push(spec.title);
      return 'no';
    });
    const info = (await loadHomeworkWeek(db, WEEK)).info.get(PKG)!;
    expect(await flowNo.schedule(info, WEDNESDAY, '15:30')).toEqual({ ok: false, message: null });
    expect(asked).toEqual([FREE_TIME_QUESTION]);
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).toBeNull();

    const flowYes = packageFlow(actions, async () => 'yes');
    expect((await flowYes.schedule(info, WEDNESDAY, '15:30')).ok).toBe(true);
    expect((await repos.assignmentPackages.get(PKG))!.calendarEventId).not.toBeNull();
  });

  it('Schere an eingeplantem Paket fragt nach; Ablehnung bei angefangenem Paket ist freundlich', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    const titles: string[] = [];
    const flow = packageFlow(actions, async (spec) => {
      titles.push(spec.title);
      return 'yes';
    });
    const r = await flow.scissor('cut', MA01, 25);
    expect(titles[0]).toMatch(/schon im Kalender eingeplant/);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/bleibt im Kalender/);
    await actions.setStatus(PKG, 'angefangen');
    const locked = await flow.scissor('cut', MA01, 24);
    expect(locked).toEqual({ ok: false, message: 'Dieses Paket hast du schon angefangen. Es bleibt so, wie es ist.' });
  });

  it('Zeit ändern bei eingeplantem Paket passt das Ende an oder lehnt freundlich ab', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    const flow = packageFlow(actions, async () => 'no');
    const info = (await loadHomeworkWeek(db, WEEK)).info.get(PKG)!;
    expect(await flow.setMinutes(info, 45)).toEqual({ ok: true, message: 'Der Kalendereintrag dauert jetzt bis 15:45 Uhr.' });
    await repos.calendarEvents.put({ ...spielen('16:00', '17:00'), id: 'termin:sport', kind: 'sport', collisionClass: 'exklusiv', title: 'Sport' });
    const r = await flow.setMinutes(info, 90);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/^So lange passt es im Kalender gerade nicht\./);
    expect((await repos.assignmentPackages.get(PKG))!.plannedMinutes).toBe(45);
  });
});

describe('Ansichtsdaten (loadHomeworkWeek, view)', () => {
  it('Fächer mit Pflicht/freiwillig, Leiste nur mit nicht eingeplanten Paketen, Fortschritt', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    const week = await loadHomeworkWeek(db, WEEK);
    expect(week.sections.map((s) => s.subjectName)).toEqual(['Deutsch', 'Mathematik']);
    const ma = week.sections.find((s) => s.subjectName === 'Mathematik')!;
    expect(ma.tasks.map((t) => [t.required, t.packages.length])).toEqual([
      [true, 1],
      [false, 1],
    ]);
    expect(ma.tasks[0]?.packages[0]).toMatchObject({ label: 'S. 24–27', plannedMinutes: 30, scheduledLabel: 'Mi 15:00' });
    expect(week.unscheduledCount).toBe(2);
    expect(week.unscheduled.map((g) => [g.subjectName, g.required.length, g.optional.length])).toEqual([
      ['Deutsch', 1, 0],
      ['Mathematik', 0, 1],
    ]);
    expect(week.packageCount).toBe(3);
    expect(progressSymbol(week.progress)).toBe('offen');
    await actions.setStatus(PKG_DE, 'geschafft');
    const later = await loadHomeworkWeek(db, WEEK);
    expect(progressSymbol(later.progress)).toBe('angefangen');
    expect(later.unscheduledCount).toBe(1); // geschafft = nicht mehr einzuplanen
  });

  it('gesperrte Trennstellen: in und neben angefangenen/geschafften Paketen', () => {
    const a = assignment('a1', [1, 2, 5, 6]);
    const packages = [pkgOf(a, 'p1', [1, 2], { order: 0, status: 'angefangen' }), pkgOf(a, 'p2', [5, 6], { order: 1 })];
    expect(lockedCuts(packages, 'a1')).toEqual({
      1: 'Dieses Paket hast du schon angefangen. Es bleibt so, wie es ist.',
      2: 'Dieses Paket hast du schon angefangen. Es bleibt so, wie es ist.',
    });
    expect(lockedCuts([pkgOf(a, 'p1', [1, 2, 5, 6])], 'a1')).toEqual({});
  });

  it('Kalenderblöcke von Paketen: Fachfarbe, Titel, Status, keine Griffe', async () => {
    await actions.setMinutes(PKG, 'M', 30);
    await actions.schedule(PKG, 'M', { date: WEDNESDAY, startTime: '15:00' });
    await actions.setStatus(PKG, 'angefangen');
    const week = await loadHomeworkWeek(db, WEEK);
    const blocks = toGridBlocks(controller.getState().view, (e) => {
      const info = e.packageRef ? week.info.get(e.packageRef.id) : undefined;
      return info ? { packageId: info.pkg.id, title: info.title, colorVar: info.colorVar, status: info.pkg.status } : null;
    });
    const b = blocks.find((x) => x.packageId === PKG);
    expect(b).toMatchObject({ title: 'Mathematik S. 24–27', status: 'angefangen', resizable: false, kind: 'aufgabe' });
    expect(b?.colorVar).toMatch(/^--color-/);
  });

  it('kleine Helfer: Label, Abgabe, Konflikttext ohne Technik', () => {
    expect(packageLabel({ pages: [], title: null })).toBe('Ganze Aufgabe');
    expect(packageLabel({ pages: [1, 2, 5], title: null })).toBe('S. 1–2, 5');
    expect(dueLabel('2026-12-04')).toBe('Fr 4. Dez');
    expect(dueLabel(null)).toBeNull();
    expect(conflictDetail({ message: 'Im Wochenplan 2026-KW49 (Revision 2) hat sich die Aufgabe „X“ geändert: Seiten.' })).toBe(
      'Im Wochenplan hat sich die Aufgabe „X“ geändert: Seiten.',
    );
    expect(buildUnscheduledGroups({ required: [], optional: [] })).toEqual([]);
  });

  it('Import über die Aktion legt Fächer und Standard-Pakete an (ensureSubjects + ensureDefaultPackages)', async () => {
    const r = await actions.importFile(JSON.stringify(plans.kw50r1()));
    expect(r.ok).toBe(true);
    expect((await repos.assignmentPackages.listByWeek('2026-KW50')).length).toBe(1);
    expect((await repos.subjects.list()).map((s) => s.name).sort()).toEqual(['Deutsch', 'Mathematik']);
    const bad = await actions.importFile('{');
    expect(bad).toMatchObject({ ok: false, message: 'Diese Datei ist kein lesbarer Wochenplan.' });
  });
});
