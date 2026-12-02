import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { createRepositories, importWeekPlan, type EigenwaertsDatabase } from '../../src/storage';
import {
  cutPackage,
  ensureDefaultPackages,
  ensureSubjects,
  listUnscheduledPackages,
  loadPackageGroups,
  loadWeekProgress,
  mergePackages,
  movePackageEvent,
  schedulePackage,
  setPackageMinutes,
  setPackageStatus,
  setSubjectColor,
  syncPackagesWithCalendar,
  unschedulePackage,
} from '../../src/features/homework/services';
import { checkPackageInvariants, statusForEvent, weekRequiredText } from '../../src/features/homework/logic';
import { SCHEMA_VERSIONS, type CalendarEvent } from '../../src/types';
import { T0, WEDNESDAY, WEEK, serviceOptions } from './fixtures';

const MA01 = '2026-KW49:2026-KW49-MA-01';
const MA02 = '2026-KW49:2026-KW49-MA-02';
const DE01 = '2026-KW49:2026-KW49-DE-01';
const PKG_MA01 = `paket:${MA01}`;

let db: EigenwaertsDatabase;
let repos: ReturnType<typeof createRepositories>;
let opts: ReturnType<typeof serviceOptions>;

beforeEach(async () => {
  db = await freshDb();
  repos = createRepositories(db);
  opts = serviceOptions();
  await importWeekPlan(db, plans.kw49r1(), T0);
  await ensureSubjects(db, opts);
  await ensureDefaultPackages(db, WEEK, opts);
});

function sport(start: string, end: string): CalendarEvent {
  return {
    id: 'termin:sport',
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: T0,
    updatedAt: T0,
    title: 'Sport',
    kind: 'sport',
    collisionClass: 'exklusiv',
    date: WEDNESDAY,
    startTime: start,
    endTime: end,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
  };
}

describe('Standard-Pakete und Zerlegen in der Datenbank', () => {
  it('jede Aufgabe hat genau ein Standard-Paket; erneuter Aufruf erzeugt nichts', async () => {
    expect((await repos.assignmentPackages.listByWeek(WEEK)).map((p) => p.id).sort()).toEqual(
      [`paket:${DE01}`, PKG_MA01, `paket:${MA02}`].sort(),
    );
    expect(await ensureDefaultPackages(db, WEEK, opts)).toEqual([]);
    expect(await repos.assignmentPackages.count()).toBe(3);
  });

  it('cutPackage/mergePackages speichern; die Aufgabe bleibt unverändert', async () => {
    const before = await repos.assignments.get(MA01);
    expect((await cutPackage(db, MA01, 25, opts)).ok).toBe(true);
    expect((await cutPackage(db, MA01, 26, opts)).ok).toBe(true);
    const list = await repos.assignmentPackages.listByAssignment(MA01);
    expect(checkPackageInvariants(before!, list)).toEqual([]);
    expect(list.sort((a, b) => a.order - b.order).map((p) => p.pages)).toEqual([[24, 25], [26], [27]]);
    expect((await mergePackages(db, MA01, 25, opts)).ok).toBe(true);
    expect((await mergePackages(db, MA01, 26, opts)).ok).toBe(true);
    expect((await repos.assignmentPackages.listByAssignment(MA01)).map((p) => p.pages)).toEqual([[24, 25, 26, 27]]);
    expect(await repos.assignments.get(MA01)).toEqual(before);
  });
});

describe('Kalender-Verknüpfung', () => {
  it('ohne Schätzung kein Einplanen (freundlicher Hinweis)', async () => {
    const r = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    expect(r).toMatchObject({ ok: false, reason: 'needs_estimate' });
    expect(!r.ok && r.message).toContain('Schätz');
    expect(await repos.calendarEvents.count()).toBe(0);
  });

  it('legt einen Aufgaben-Eintrag an: Dauer = Schätzung, Titel aus dem Fach, packageRef gesetzt', async () => {
    await setPackageMinutes(db, PKG_MA01, 45, opts);
    const r = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.action).toBe('placed');
    expect(r.event).toMatchObject({
      kind: 'aufgabe',
      collisionClass: 'aufgabe',
      date: WEDNESDAY,
      startTime: '15:00',
      endTime: '15:45',
      title: 'Mathematik S. 24–27',
      packageRef: { type: 'assignmentPackage', id: PKG_MA01 },
    });
    expect((await repos.assignmentPackages.get(PKG_MA01))?.calendarEventId).toBe(r.event.id);
    expect(await listUnscheduledPackages(db, WEEK)).toHaveLength(2);
  });

  it('ein Paket kann nicht doppelt eingeplant werden: zweites Einplanen verschiebt den Eintrag', async () => {
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    const first = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    const second = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '16:00' }, opts);
    expect(first.ok && second.ok).toBe(true);
    expect(second.ok && second.action).toBe('moved');
    const events = await repos.calendarEvents.list();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: first.ok ? first.event.id : '', startTime: '16:00', endTime: '16:30' });
  });

  it('prüft mit canPlace: fester Termin lehnt ab, nichts wird gespeichert', async () => {
    await repos.calendarEvents.put(sport('15:00', '16:00'));
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    const r = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:15' }, opts);
    expect(r).toMatchObject({ ok: false, reason: 'overlaps_exclusive', conflictWithIds: ['termin:sport'] });
    expect((await repos.assignmentPackages.get(PKG_MA01))?.calendarEventId).toBeNull();
    expect(await repos.calendarEvents.count()).toBe(1);
  });

  it('Verschieben ändert nur den Eintrag; Entfernen setzt calendarEventId = null', async () => {
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    const placed = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    const pkgBefore = await repos.assignmentPackages.get(PKG_MA01);
    const moved = await movePackageEvent(db, PKG_MA01, { date: '2026-12-03', startTime: '14:00' }, opts);
    expect(moved.ok && moved.event).toMatchObject({ date: '2026-12-03', startTime: '14:00', endTime: '14:30' });
    expect(await repos.assignmentPackages.get(PKG_MA01)).toEqual(pkgBefore);

    await unschedulePackage(db, PKG_MA01, opts);
    expect((await repos.assignmentPackages.get(PKG_MA01))?.calendarEventId).toBeNull();
    expect(await repos.calendarEvents.get(placed.ok ? placed.event.id : '')).toBeUndefined();
    expect((await listUnscheduledPackages(db, WEEK)).map((i) => i.pkg.id)).toContain(PKG_MA01);
  });

  it('neue Schätzung passt den Eintrag an – oder bleibt unverändert, wenn es nicht passt', async () => {
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    await repos.calendarEvents.put(sport('16:00', '17:00'));
    const ok = await setPackageMinutes(db, PKG_MA01, 60, opts);
    expect(ok.ok).toBe(true);
    const id = (await repos.assignmentPackages.get(PKG_MA01))!.calendarEventId!;
    expect((await repos.calendarEvents.get(id))?.endTime).toBe('16:00');
    const tooLong = await setPackageMinutes(db, PKG_MA01, 90, opts);
    expect(tooLong).toMatchObject({ ok: false, reason: 'overlaps_exclusive' });
    expect((await repos.assignmentPackages.get(PKG_MA01))?.plannedMinutes).toBe(60);
    expect((await repos.calendarEvents.get(id))?.endTime).toBe('16:00');
  });

  it('Status und Abhaken im Kalender bleiben konsistent: der Eintrag liest den Paketstatus', async () => {
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    const placed = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    await setPackageStatus(db, PKG_MA01, 'geschafft', opts);
    const event = await repos.calendarEvents.get(placed.ok ? placed.event.id : '');
    expect(statusForEvent(event!, await repos.assignmentPackages.list())).toBe('geschafft');
    expect((await repos.assignmentPackages.get(PKG_MA01))?.completedAt).toBe(opts.clock());
    await setPackageStatus(db, PKG_MA01, 'offen', opts);
    expect(await repos.assignmentPackages.get(PKG_MA01)).toMatchObject({ status: 'offen', completedAt: null });
  });

  it('eingeplantes Paket zerlegen: erst Rückfrage, dann bleibt der Eintrag beim vorderen Teil', async () => {
    await setPackageMinutes(db, PKG_MA01, 60, opts);
    const placed = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    const ask = await cutPackage(db, MA01, 25, opts);
    expect(ask).toMatchObject({ ok: false, needsConfirmation: true, reason: 'package_scheduled' });
    expect(await repos.assignmentPackages.listByAssignment(MA01)).toHaveLength(1);
    const done = await cutPackage(db, MA01, 25, { ...opts, confirmed: true });
    expect(done.ok).toBe(true);
    const front = await repos.assignmentPackages.get(PKG_MA01);
    expect(front).toMatchObject({ pages: [24, 25], calendarEventId: placed.ok ? placed.event.id : '' });
    expect(await repos.calendarEvents.count()).toBe(1);
    expect((await listUnscheduledPackages(db, WEEK)).some((i) => i.pkg.pages.join() === '26,27')).toBe(true);
  });

  it('Abgleich: im Kalender gelöschter Eintrag → Paket wieder einzuplanen; Rückgängig verbindet wieder', async () => {
    await setPackageMinutes(db, PKG_MA01, 30, opts);
    const placed = await schedulePackage(db, PKG_MA01, { date: WEDNESDAY, startTime: '15:00' }, opts);
    if (!placed.ok) throw new Error('nicht eingeplant');
    // Kalender entfernt den Eintrag direkt (wie planRemove + persistChanges)
    await repos.calendarEvents.delete(placed.event.id);
    expect((await listUnscheduledPackages(db, WEEK)).map((i) => i.pkg.id)).toContain(PKG_MA01);
    const r1 = await syncPackagesWithCalendar(db, opts);
    expect(r1.unlinkedPackageIds).toEqual([PKG_MA01]);
    expect((await repos.assignmentPackages.get(PKG_MA01))?.calendarEventId).toBeNull();
    // Rueckgaengig im Kalender bringt den Eintrag zurueck
    await repos.calendarEvents.put(placed.event);
    const r2 = await syncPackagesWithCalendar(db, opts);
    expect(r2.relinkedPackageIds).toEqual([PKG_MA01]);
    expect((await repos.assignmentPackages.get(PKG_MA01))?.calendarEventId).toBe(placed.event.id);
  });
});

describe('Listen und Fortschritt für die UI', () => {
  it('gruppiert nach Fach, Pflicht und freiwillig getrennt; freiwillige ändern den Pflichtstatus nicht', async () => {
    const groups = await loadPackageGroups(db, WEEK);
    expect(groups.required.map((g) => g.subjectName)).toEqual(['Deutsch', 'Mathematik']);
    expect(groups.optional.map((g) => [g.subjectName, g.items.map((i) => i.pkg.id)])).toEqual([['Mathematik', [`paket:${MA02}`]]]);
    expect(groups.required[0]?.subject?.color).toMatch(/^--color-/);

    await setPackageStatus(db, `paket:${MA02}`, 'geschafft', opts);
    expect(weekRequiredText(await loadWeekProgress(db, WEEK))).toBe('Noch 2 Pflichtaufgaben offen');
    await setPackageStatus(db, PKG_MA01, 'geschafft', opts);
    await setPackageStatus(db, `paket:${DE01}`, 'geschafft', opts);
    await setPackageStatus(db, `paket:${MA02}`, 'offen', opts);
    expect(weekRequiredText(await loadWeekProgress(db, WEEK))).toBe('Alle Pflichtaufgaben dieser Woche bearbeitet');
    // Geschaffte Pakete stehen nicht bei „Noch einzuplanen“
    expect((await listUnscheduledPackages(db, WEEK)).map((i) => i.pkg.id)).toEqual([`paket:${MA02}`]);
  });

  it('Fächer: fehlende angelegt, Farbe änderbar, erneuter Aufruf legt nichts doppelt an', async () => {
    const subjects = await repos.subjects.list();
    expect(subjects.map((s) => [s.name, s.shortName]).sort()).toEqual([
      ['Deutsch', 'DE'],
      ['Mathematik', 'MA'],
    ]);
    expect(new Set(subjects.map((s) => s.color)).size).toBe(2);
    expect(await ensureSubjects(db, opts)).toEqual([]);
    const math = subjects.find((s) => s.name === 'Mathematik')!;
    expect(await setSubjectColor(db, math.id, '--color-apricot', opts)).toMatchObject({ ok: true, subject: { color: '--color-apricot' } });
    expect(await setSubjectColor(db, math.id, 'pink', opts)).toMatchObject({ ok: false });
  });
});
