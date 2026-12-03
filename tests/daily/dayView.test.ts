import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { loadDayView, setItemStatus } from '../../src/features/daily/services';
import {
  DAY_VIEW_TEXTS,
  PACKAGE_SIZE_NOTE,
  buildDayView,
  formatDayTitle,
  momentOf,
  plannedLocationOf,
  type DayHortItem,
  type DayPackageItem,
} from '../../src/features/daily/logic';
import { buildWeekView, emptyWeekData } from '../../src/features/calendar/state/weekData';
import { EX_EN, EX_SU, MONDAY, PKG_DE, PKG_MA, SAT, WED, dumpStores, opts, planWednesday, seed } from './fixtures';

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

const NOW_WED = { date: WED, time: '12:00' };

describe('Tagesansicht „Heute“', () => {
  it('Schule, Zeitmarke, Hort mit Paketen, Sport, Spielen, Deutsch – nach Zeit sortiert', async () => {
    const day = await loadDayView(db, WED, { now: NOW_WED });
    expect(day.title).toBe('Mittwoch, 2. Dezember');
    expect(day.isToday).toBe(true);
    expect(day.isEmpty).toBe(false);
    expect(day.timeline.map((i) => `${i.type}:${i.type === 'zeitmarke' ? i.time : i.startTime}`)).toEqual([
      'eintrag:08:00',
      'zeitmarke:10:00',
      'hort:13:00',
      'eintrag:16:30',
      'eintrag:17:30',
      'paket:18:30',
    ]);
    const school = day.timeline[0];
    expect(school?.type === 'eintrag' && school.category).toBe('schule');
    expect(school?.type === 'eintrag' && school.fromSeries).toBe(true);
    const play = day.timeline[4];
    expect(play?.type === 'eintrag' && play.category).toBe('freizeit');

    const hortItem = day.timeline[2] as DayHortItem;
    expect(hortItem.children.map((c) => (c.type === 'paket' ? c.ref.type : c.id))).toEqual(['assignmentPackage', 'examLearningPackage']);
  });

  it('Pakete: Fachfarbe, Titel, Status, geplante Dauer, Hort-Zugehörigkeit und Lernort', async () => {
    const day = await loadDayView(db, WED, { now: NOW_WED });
    const [ma, learn, de] = day.packages as [DayPackageItem, DayPackageItem, DayPackageItem];
    expect(ma).toMatchObject({
      category: 'hausaufgabe',
      title: 'Mathematik S. 24–27',
      subjectName: 'Mathematik',
      status: 'offen',
      required: true,
      plannedMinutes: 30,
      startTime: '14:00',
      endTime: '14:30',
      plannedLocation: 'hort',
      done: false,
    });
    expect(ma.hortId).toBe(`serie:hort@${WED}`);
    expect(ma.colorVar).toMatch(/^--color-/);
    expect(learn).toMatchObject({ category: 'lernpaket', title: 'Mathearbeit: Einmaleins üben', required: null, plannedLocation: 'hort', examId: 'EX-2026-12-11-MA' });
    expect(de).toMatchObject({ subjectName: 'Deutsch', plannedLocation: 'zuhause', hortId: null, dueDate: '2026-12-04' });
    expect(day.progress.note).toBe(PACKAGE_SIZE_NOTE);
  });

  it('Klassenarbeit: Zeitmarke nur mit Beginn, ohne Uhrzeit nur Tageshinweis (nichts erfunden)', async () => {
    const day = await loadDayView(db, WED, { now: NOW_WED });
    const mark = day.timeline.find((i) => i.type === 'zeitmarke');
    expect(mark).toMatchObject({ examId: EX_SU, time: '10:00', title: 'Sachkundetest' });
    expect(mark && 'endTime' in mark).toBe(false);
    expect(day.examHints).toHaveLength(1);
    expect(day.examHints[0]).toMatchObject({ examId: EX_EN, time: null, kind: 'tageshinweis' });
    expect(day.examHints[0]?.label).toContain(DAY_VIEW_TEXTS.examTimeUnknown);
  });

  it('(11) erledigte Pakete bleiben sichtbar; Abhaken ist umkehrbar', async () => {
    const done = await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    expect(done.ok && done.completedAt).toBeTruthy();
    const learn = await setItemStatus(db, { type: 'examLearningPackage', id: learnPkgId }, 'geschafft', opts());
    expect(learn.ok).toBe(true);

    let day = await loadDayView(db, WED, { now: { date: WED, time: '19:30' } });
    expect(day.packages).toHaveLength(3);
    expect(day.packages.filter((p) => p.done).map((p) => p.ref.id)).toEqual([PKG_MA, learnPkgId]);
    expect(day.progress.lines.map((l) => [l.symbol, l.text])).toEqual([
      ['○', '0 von 1 Deutschpaket geschafft'],
      ['✓', '1 von 1 Mathepaket geschafft'],
      ['✓', '1 von 1 Lernpaket geschafft'],
    ]);

    const back = await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'offen', opts());
    expect(back.ok && back.completedAt).toBeNull();
    day = await loadDayView(db, WED, { now: NOW_WED });
    expect(day.packages.find((p) => p.ref.id === PKG_MA)?.done).toBe(false);
    // Status nur am Paket: Pflicht bleibt Pflicht
    expect((await db.get('assignmentPackages', PKG_MA))?.required).toBe(true);
  });

  it('isPast hängt nur vom übergebenen „jetzt“ ab (keine versteckte Uhr)', async () => {
    const early = await loadDayView(db, WED, { now: { date: WED, time: '14:10' } });
    const late = await loadDayView(db, WED, { now: { date: WED, time: '14:30' } });
    expect(early.packages[0]?.isPast).toBe(false);
    expect(late.packages[0]?.isPast).toBe(true);
    const onlyDate = await loadDayView(db, WED, { now: { date: WED, time: null } });
    expect(onlyDate.packages.every((p) => !p.isPast)).toBe(true);
    const nextDay = await loadDayView(db, WED, { now: { date: '2026-12-03', time: null } });
    expect(nextDay.packages.every((p) => p.isPast)).toBe(true);
    expect(nextDay.isToday).toBe(false);
  });

  it('Wochenende: leere Ansicht ist gültig und freundlich', async () => {
    const day = await loadDayView(db, SAT, { now: { date: SAT, time: '10:00' } });
    expect(day.isWeekend).toBe(true);
    expect(day.isEmpty).toBe(true);
    expect(day.timeline).toEqual([]);
    expect(day.packages).toEqual([]);
    expect(day.emptyText).toBe(DAY_VIEW_TEXTS.emptyWeekend);
    expect(day.progress.lines).toEqual([]);
    expect(day.offer.offered).toBe(false);
    expect(day.offer.manualAvailable).toBe(true);
  });

  it('Laden der Tagesansicht verändert nichts', async () => {
    const before = await dumpStores(db);
    await loadDayView(db, WED, { now: NOW_WED });
    await loadDayView(db, SAT, { now: { date: SAT, time: '10:00' } });
    expect(await dumpStores(db)).toEqual(before);
  });
});

describe('reine Bausteine', () => {
  it('buildDayView ohne Daten: leerer Werktag mit freundlichem Satz', () => {
    const view = buildDayView({
      date: WED,
      now: { date: WED, time: null },
      week: buildWeekView(emptyWeekData(MONDAY)),
      exams: [],
      sources: { assignmentPackages: [], assignments: [], examPackages: [], exams: [], subjects: [] },
    });
    expect(view.isEmpty).toBe(true);
    expect(view.emptyText).toBe(DAY_VIEW_TEXTS.emptyWeekday);
  });

  it('plannedLocationOf: nur vollständig im Hort = hort', () => {
    const horts = [{ date: WED, startTime: '13:00', endTime: '16:00' }];
    expect(plannedLocationOf({ date: WED, startTime: '13:00', endTime: '16:00' }, horts)).toBe('hort');
    expect(plannedLocationOf({ date: WED, startTime: '15:45', endTime: '16:15' }, horts)).toBe('zuhause');
    expect(plannedLocationOf({ date: '2026-12-03', startTime: '14:00', endTime: '14:30' }, horts)).toBe('zuhause');
  });

  it('momentOf und formatDayTitle', () => {
    expect(momentOf(new Date(2026, 11, 2, 9, 5))).toEqual({ date: WED, time: '09:05' });
    expect(formatDayTitle('2026-12-05')).toBe('Samstag, 5. Dezember');
    expect(formatDayTitle('kaputt')).toBe('');
  });

  it('PKG_DE liegt außerhalb des Horts (Sanity)', async () => {
    const pkg = await db.get('assignmentPackages', PKG_DE);
    const ev = pkg?.calendarEventId ? await db.get('calendarEvents', pkg.calendarEventId) : undefined;
    expect(ev?.hortContainerId).toBeNull();
  });
});
