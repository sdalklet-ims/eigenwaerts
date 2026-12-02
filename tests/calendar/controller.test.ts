import { beforeEach, describe, expect, it } from 'vitest';
import { resetIndexedDb } from '../helpers';
import { openDatabase, createRepositories, type EigenwaertsDatabase } from '../../src/storage';
import { CalendarController } from '../../src/features/calendar/state/controller';
import { boundsFromSettings } from '../../src/features/calendar/state/persistence';
import { toGridBlocks } from '../../src/features/calendar/state/weekData';
import { occurrenceId } from '../../src/features/calendar/logic';
import { APP_SETTINGS_ID, SCHEMA_VERSIONS } from '../../src/types';
import { MONDAY, TUESDAY, WEDNESDAY, counterIds, fixedClock, series } from './fixtures';

let db: EigenwaertsDatabase;

async function controller(database = db) {
  const c = new CalendarController(database, { clock: fixedClock(), makeId: counterIds(), today: () => WEDNESDAY });
  await c.init();
  return c;
}

async function reopen(): Promise<EigenwaertsDatabase> {
  db.close();
  db = await openDatabase();
  return db;
}

function mustBeReady<T extends { status: string }>(plan: T): Extract<T, { status: 'ready' }> {
  expect(plan.status).toBe('ready');
  return plan as Extract<T, { status: 'ready' }>;
}

beforeEach(async () => {
  resetIndexedDb();
  db = await openDatabase();
});

describe('CalendarController: speichern und neu laden', () => {
  it('lädt die Woche des heutigen Tages mit Standard-Tageszeiten', async () => {
    const c = await controller();
    expect(c.getState().status).toBe('ready');
    expect(c.getState().monday).toBe(MONDAY);
    expect(c.getState().bounds).toEqual({ startMinutes: 420, endMinutes: 1200 });
  });

  it('Tageszeiten kommen aus AppSettings, ungültige fallen auf 07:00–20:00 zurück', async () => {
    expect(boundsFromSettings({ dayStart: '08:00', dayEnd: '18:30' })).toEqual({ startMinutes: 480, endMinutes: 1110 });
    expect(boundsFromSettings({ dayStart: '08:07', dayEnd: '18:00' })).toEqual({ startMinutes: 420, endMinutes: 1200 });
    expect(boundsFromSettings({ dayStart: 'xx', dayEnd: '18:00' })).toEqual({ startMinutes: 420, endMinutes: 1200 });
    await createRepositories(db).settings.put({
      id: APP_SETTINGS_ID,
      schemaVersion: SCHEMA_VERSIONS.appSettings,
      createdAt: 'x',
      updatedAt: 'x',
      dataBaseUrl: 'data/',
      dayStart: '08:00',
      dayEnd: '19:00',
      defaultPackageMinutes: 30,
      reducedMotion: false,
      lastIndexCheckAt: null,
      lastBackupAt: null,
    });
    const c = await controller();
    expect(c.getState().bounds).toEqual({ startMinutes: 480, endMinutes: 1140 });
  });

  it('angelegte und verschobene Lernzeit überlebt ein Neuladen', async () => {
    const c = await controller();
    const created = mustBeReady(
      c.planCreate({ title: 'Lernzeit', kind: 'lernen', date: WEDNESDAY, startTime: '15:00', endTime: '15:30', repeat: false }, 'Lernzeit'),
    );
    expect(await c.commit(created.step)).toBe(true);
    const id = created.resultId!;
    const moved = mustBeReady(c.planUpdate({ id, date: TUESDAY, startTime: '16:15', endTime: '16:45' }));
    expect(moved.step.label).toBe('„Lernzeit“ verschoben');
    await c.commit(moved.step);

    const again = await controller(await reopen());
    const entry = again.getState().view.entries.get(id);
    expect(entry).toMatchObject({ date: TUESDAY, startTime: '16:15', endTime: '16:45', kind: 'lernen', collisionClass: 'aufgabe' });
    expect(entry?.event?.packageRef).toBeNull();
  });

  it('Rückgängig stellt in der Datenbank wieder her, Wiederholen wendet erneut an', async () => {
    const c = await controller();
    const created = mustBeReady(
      c.planCreate({ title: '', kind: 'spielen', date: WEDNESDAY, startTime: '17:00', endTime: '18:00', repeat: false }, 'Spielen'),
    );
    await c.commit(created.step);
    const id = created.resultId!;
    await c.commit(mustBeReady(c.planUpdate({ id, date: WEDNESDAY, startTime: '17:00', endTime: '18:30' })).step);
    expect(c.getState().undoLabel).toBe('Dauer von „Spielen“ geändert');

    expect(await c.undo()).toBe('Dauer von „Spielen“ geändert');
    expect(c.getState().view.entries.get(id)?.endTime).toBe('18:00');
    expect(c.getState().canRedo).toBe(true);
    expect(c.getState().redoLabel).toBe('Dauer von „Spielen“ geändert');
    expect((await createRepositories(db).calendarEvents.get(id))?.endTime).toBe('18:00');

    await c.undo();
    expect(await createRepositories(db).calendarEvents.get(id)).toBeUndefined();
    expect(c.getState().canUndo).toBe(false);

    await c.redo();
    await c.redo();
    expect((await createRepositories(db).calendarEvents.get(id))?.endTime).toBe('18:30');
  });

  it('Rückgängig wirkt auch, wenn inzwischen eine andere Woche angezeigt wird', async () => {
    const c = await controller();
    const created = mustBeReady(
      c.planCreate({ title: 'Lesen', kind: 'lernen', date: WEDNESDAY, startTime: '15:00', endTime: '15:30', repeat: false }, 'Lernzeit'),
    );
    await c.commit(created.step);
    await c.nextWeek();
    expect(c.getState().view.entries.size).toBe(0);
    await c.undo();
    expect(await createRepositories(db).calendarEvents.get(created.resultId!)).toBeUndefined();
  });

  it('abgelehnte Platzierung (Lernzeit in der Schule) ändert nichts', async () => {
    const repos = createRepositories(db);
    await repos.recurringEvents.put(series('serie:schule', { title: 'Schule', kind: 'schule', weekdays: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '13:00' }));
    const c = await controller();
    const plan = c.planCreate({ title: 'Mathe', kind: 'lernen', date: WEDNESDAY, startTime: '10:00', endTime: '10:30', repeat: false }, 'Lernzeit');
    expect(plan.status).toBe('rejected');
    expect(plan.status === 'rejected' && plan.message).toBe('Um diese Zeit ist schon Schule. Such dir gern eine andere Zeit aus.');
    expect(await repos.calendarEvents.count()).toBe(0);
  });

  it('Lernzeit auf geplanter Freizeit braucht eine Rückfrage', async () => {
    const c = await controller();
    await c.commit(mustBeReady(c.planCreate({ title: 'Spielen', kind: 'spielen', date: WEDNESDAY, startTime: '15:00', endTime: '17:00', repeat: false }, 'Spielen')).step);
    const plan = mustBeReady(c.planCreate({ title: 'Lesen', kind: 'lernen', date: WEDNESDAY, startTime: '15:30', endTime: '16:00', repeat: false }, 'Lernzeit'));
    expect(plan.confirmation?.message).toBe('Hier hattest du Spielen geplant. Möchtest du trotzdem hierhin planen?');
  });
});

describe('CalendarController: Serien', () => {
  beforeEach(async () => {
    await createRepositories(db).recurringEvents.put(series('serie:sport')); // Dienstag 15:00–16:00
  });

  it('fragt bei einem Vorkommen nach dem Umfang', async () => {
    const c = await controller();
    const id = occurrenceId('serie:sport', TUESDAY);
    expect(c.planUpdate({ id, date: TUESDAY, startTime: '16:00', endTime: '17:00' }).status).toBe('needsScope');
    expect(c.planRemove(id).status).toBe('needsScope');
  });

  it('„nur diesen Termin“ ändert die Serie nicht (nur Ausnahme) und überlebt ein Neuladen', async () => {
    const c = await controller();
    const id = occurrenceId('serie:sport', TUESDAY);
    const plan = mustBeReady(c.planUpdate({ id, date: TUESDAY, startTime: '16:00', endTime: '17:00', scope: 'one' }));
    await c.commit(plan.step);

    const again = await controller(await reopen());
    const s = await createRepositories(db).recurringEvents.get('serie:sport');
    expect(s).toMatchObject({ weekdays: [2], startTime: '15:00', endTime: '16:00', exceptionDates: [TUESDAY] });
    const entries = [...again.getState().view.entries.values()];
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: plan.resultId, startTime: '16:00', endTime: '17:00', series: null });
    // Nächste Woche gilt die Serie unverändert.
    await again.nextWeek();
    expect(again.getState().view.entries.get(occurrenceId('serie:sport', '2026-12-08'))?.startTime).toBe('15:00');
  });

  it('„alle Termine“ ändert die Serie (auch den Wochentag)', async () => {
    const c = await controller();
    const id = occurrenceId('serie:sport', TUESDAY);
    const plan = mustBeReady(c.planUpdate({ id, date: WEDNESDAY, startTime: '15:30', endTime: '16:30', scope: 'all' }));
    expect(plan.resultId).toBe(occurrenceId('serie:sport', WEDNESDAY));
    await c.commit(plan.step);
    const s = await createRepositories(db).recurringEvents.get('serie:sport');
    expect(s).toMatchObject({ weekdays: [3], startTime: '15:30', endTime: '16:30', exceptionDates: [] });
    await c.undo();
    expect(await createRepositories(db).recurringEvents.get('serie:sport')).toMatchObject({ weekdays: [2], startTime: '15:00' });
  });

  it('Entfernen nur dieses Vorkommens trägt eine Ausnahme ein', async () => {
    const c = await controller();
    const id = occurrenceId('serie:sport', TUESDAY);
    await c.commit(mustBeReady(c.planRemove(id, 'one')).step);
    expect(c.getState().view.entries.size).toBe(0);
    expect((await createRepositories(db).recurringEvents.get('serie:sport'))?.exceptionDates).toEqual([TUESDAY]);
  });

  it('neue wiederkehrende Einträge beginnen am gewählten Tag', async () => {
    const c = await controller();
    const plan = mustBeReady(c.planCreate({ title: 'Tanzen', kind: 'tanzen', date: WEDNESDAY, startTime: '16:00', endTime: '17:00', repeat: true }, 'Tanzen'));
    await c.commit(plan.step);
    const all = await createRepositories(db).recurringEvents.list();
    expect(all.find((s) => s.title === 'Tanzen')).toMatchObject({ weekdays: [3], validFrom: WEDNESDAY, collisionClass: 'exklusiv' });
    await c.prevWeek();
    expect([...c.getState().view.entries.values()].some((e) => e.title === 'Tanzen')).toBe(false);
  });
});

describe('CalendarController: Hort', () => {
  beforeEach(async () => {
    await createRepositories(db).recurringEvents.put(
      series('serie:hort', { title: 'Hort', kind: 'hort', collisionClass: 'rahmen', weekdays: [1, 2, 3, 4], startTime: '13:00', endTime: '16:00' }),
    );
  });

  it('Lernzeit im Hort ist erlaubt und wird eingerückt dargestellt', async () => {
    const c = await controller();
    const plan = mustBeReady(c.planCreate({ title: 'Mathe', kind: 'lernen', date: WEDNESDAY, startTime: '14:00', endTime: '14:30', repeat: false }, 'Lernzeit'));
    await c.commit(plan.step);
    const hortId = occurrenceId('serie:hort', WEDNESDAY);
    const stored = await createRepositories(db).calendarEvents.get(plan.resultId!);
    expect(stored?.hortContainerId).toBe(hortId);
    const block = toGridBlocks(c.getState().view).find((b) => b.id === plan.resultId);
    expect(block).toMatchObject({ dayIndex: 2, parentId: hortId, kind: 'lernen' });
    expect(toGridBlocks(c.getState().view).find((b) => b.id === hortId)?.kind).toBe('hort');
  });

  it('Hort verkürzen: Aufgabe bleibt unverändert, wird gemeldet; Undo stellt alles her', async () => {
    const c = await controller();
    const task = mustBeReady(c.planCreate({ title: 'Mathe', kind: 'lernen', date: WEDNESDAY, startTime: '15:00', endTime: '15:30', repeat: false }, 'Lernzeit'));
    await c.commit(task.step);
    const hortId = occurrenceId('serie:hort', WEDNESDAY);
    const plan = mustBeReady(c.planUpdate({ id: hortId, date: WEDNESDAY, startTime: '13:00', endTime: '14:30', scope: 'one' }));
    expect(plan.displaced).toEqual({
      ids: [task.resultId],
      change: 'endsEarlier',
      message: 'Eine Aufgabe liegt jetzt außerhalb der Hortzeit. Sie bleibt in deinem Kalender.',
    });
    await c.commit(plan.step);
    const repos = createRepositories(db);
    const t = await repos.calendarEvents.get(task.resultId!);
    expect(t).toMatchObject({ startTime: '15:00', endTime: '15:30', hortContainerId: null });
    const horts = await repos.hortContainers.list();
    expect(horts).toHaveLength(1);
    expect(horts[0]).toMatchObject({ date: WEDNESDAY, startTime: '13:00', endTime: '14:30', recurringEventId: 'serie:hort' });
    // Serie unverändert bis auf die Ausnahme
    expect(await repos.recurringEvents.get('serie:hort')).toMatchObject({ startTime: '13:00', endTime: '16:00', exceptionDates: [WEDNESDAY] });

    await c.undo();
    expect(await repos.hortContainers.count()).toBe(0);
    expect((await repos.calendarEvents.get(task.resultId!))?.hortContainerId).toBe(hortId);
    expect((await repos.recurringEvents.get('serie:hort'))?.exceptionDates).toEqual([]);
  });

  it('zweiter Hort am selben Tag wird abgelehnt', async () => {
    const c = await controller();
    const plan = c.planCreate({ title: 'Hort', kind: 'hort', date: WEDNESDAY, startTime: '15:00', endTime: '17:00', repeat: false }, 'Hort');
    expect(plan).toMatchObject({ status: 'rejected', message: 'Hier gibt es schon eine Hortzeit.' });
  });

  it('Hort-Serie für alle Termine verkürzen meldet verdrängte Aufgaben der Woche', async () => {
    const c = await controller();
    const task = mustBeReady(c.planCreate({ title: 'Lesen', kind: 'lernen', date: TUESDAY, startTime: '15:15', endTime: '15:45', repeat: false }, 'Lernzeit'));
    await c.commit(task.step);
    const plan = mustBeReady(
      c.planUpdate({ id: occurrenceId('serie:hort', WEDNESDAY), date: WEDNESDAY, startTime: '13:00', endTime: '15:00', scope: 'all' }),
    );
    expect(plan.displaced?.ids).toEqual([task.resultId]);
    expect(plan.displaced?.change).toBe('endsEarlier');
    await c.commit(plan.step);
    expect(await createRepositories(db).recurringEvents.get('serie:hort')).toMatchObject({ endTime: '15:00', exceptionDates: [] });
    expect((await createRepositories(db).calendarEvents.get(task.resultId!))?.startTime).toBe('15:15');
  });

  it('Hort entfernen: Aufgaben bleiben, Hinweis nennt die Anzahl', async () => {
    const c = await controller();
    const task = mustBeReady(c.planCreate({ title: 'Mathe', kind: 'lernen', date: WEDNESDAY, startTime: '14:00', endTime: '14:30', repeat: false }, 'Lernzeit'));
    await c.commit(task.step);
    const plan = mustBeReady(c.planRemove(occurrenceId('serie:hort', WEDNESDAY), 'one'));
    expect(plan.displaced?.message).toBe('Eine Aufgabe liegt jetzt außerhalb der Hortzeit. Sie bleibt in deinem Kalender.');
    await c.commit(plan.step);
    expect((await createRepositories(db).calendarEvents.get(task.resultId!))).toMatchObject({ startTime: '14:00', hortContainerId: null });
  });

  it('„Alle Termine“ wird abgelehnt, wenn ein Vorkommen der Woche kollidiert', async () => {
    const repos = createRepositories(db);
    await repos.recurringEvents.put(series('serie:sport', { weekdays: [1, 2] })); // Mo+Di 15:00–16:00 (exklusiv, im Hort erlaubt)
    const c = await controller();
    await c.commit(mustBeReady(c.planCreate({ title: 'Mathe', kind: 'lernen', date: MONDAY, startTime: '16:00', endTime: '16:30', repeat: false }, 'Lernzeit')).step);
    const plan = c.planUpdate({ id: occurrenceId('serie:sport', TUESDAY), date: TUESDAY, startTime: '15:30', endTime: '16:30', scope: 'all' });
    expect(plan).toMatchObject({ status: 'rejected', message: 'Um diese Zeit ist schon Mathe geplant. Magst du sie vorher woanders hinlegen?' });
    // nur dieser Termin geht
    expect(c.planUpdate({ id: occurrenceId('serie:sport', TUESDAY), date: TUESDAY, startTime: '15:30', endTime: '16:30', scope: 'one' }).status).toBe('ready');
  });

  it('Hobby ist ein fester Termin (exklusiv) und zeigt 🎨', async () => {
    const c = await controller();
    const plan = mustBeReady(
      c.planCreate({ title: '', kind: 'sonstiges', collisionClass: 'exklusiv', date: WEDNESDAY, startTime: '17:00', endTime: '18:00', repeat: false }, 'Hobby'),
    );
    await c.commit(plan.step);
    const block = toGridBlocks(c.getState().view).find((b) => b.id === plan.resultId);
    expect(block).toMatchObject({ title: 'Hobby', kind: 'sonstiges', symbol: '🎨' });
    expect(c.planCreate({ title: 'Lesen', kind: 'lernen', date: WEDNESDAY, startTime: '17:30', endTime: '18:00', repeat: false }, 'Lernzeit').status).toBe('rejected');
  });
});
