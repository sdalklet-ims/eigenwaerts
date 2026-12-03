// Wochenbuch (§19). Fantasiedaten aus tests/daily/fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb, plans } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { saveDailyReflection, setItemStatus } from '../../src/features/daily/services';
import { addOwnInsight, listWeekbook, loadWeekbookWeek, saveWeeklyReflection } from '../../src/features/weekbook/services';
import { collectWeekbookWeekIds, weekTitle } from '../../src/features/weekbook/logic';
import { EX_EN, EX_SU, KW49, PKG_MA, WED, dumpStores, opts, planWednesday, seed } from '../daily/fixtures';

const KW50 = '2026-KW50';
const KW51 = '2026-KW51';
const LATER = '2026-12-14'; // Montag KW51

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Wochenliste', () => {
  it('neueste zuerst, nur bis zur laufenden Woche, mit sachlichen Zahlen', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    await saveDailyReflection(db, WED, { satisfaction: 5 }, opts());
    let list = await listWeekbook(db, opts(WED));
    expect(list.map((w) => w.weekId)).toEqual([KW49]);
    expect(list[0]).toMatchObject({
      title: 'KW 49 · 30. Nov – 6. Dez',
      status: 'laufend',
      requiredDone: 1,
      requiredTotal: 2,
      optionalTotal: 1,
      examCount: 2,
      dailyReflectionCount: 1,
      hasWeeklyReflection: false,
    });
    expect(list[0]?.lines).toEqual(['1 von 2 Pflichtaufgaben geschafft', '0 von 1 freiwilligen Aufgabe geschafft', '2 Klassenarbeiten', '1 Tagesrückblick']);

    list = await listWeekbook(db, opts(LATER));
    expect(list.map((w) => w.weekId)).toEqual([KW51, KW50, KW49]);
    expect(list.map((w) => w.status)).toEqual(['laufend', 'vergangen', 'vergangen']);
  });

  it('keine Rangliste oder Bewertung in der Zusammenfassung', async () => {
    await saveWeeklyReflection(db, KW49, { satisfaction: 1 }, opts());
    const list = await listWeekbook(db, opts(LATER));
    const text = JSON.stringify(list).toLowerCase();
    for (const w of ['beste', 'schlecht', 'rang', 'platz', '%', 'punkte']) expect(text).not.toContain(w);
    expect(list.find((w) => w.weekId === KW49)?.lines).toContain('Wochenrückblick ausgefüllt');
  });

  it('leere Datenbank: keine Wochen; Serien allein machen keine Woche', async () => {
    const empty = await freshDb();
    expect(await listWeekbook(empty, opts())).toEqual([]);
    expect(
      collectWeekbookWeekIds(
        { weekSnapshots: [], assignments: [], assignmentPackages: [], calendarEvents: [], exams: [], dailyReflections: [], weeklyReflections: [] },
        WED,
      ),
    ).toEqual([]);
    expect(weekTitle('kaputt')).toBe('');
  });
});

describe('Eine Woche im Wochenbuch', () => {
  it('Kalenderübersicht mit Typ, Zeit, Fach, Status und Hort', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    const week = await loadWeekbookWeek(db, KW49, opts(LATER));
    if (!week) throw new Error('keine Woche');
    expect(week.days).toHaveLength(7);
    const wed = week.days[2];
    expect(wed?.label).toBe('Mi');
    const summary = wed?.blocks.map((b) => [b.type, b.kind, b.startTime, b.endTime, b.subjectName, b.status, b.hortId !== null]);
    expect(summary).toEqual([
      ['termin', 'schule', '08:00', '13:00', null, null, false],
      ['hort', 'hort', '13:00', '16:00', null, null, false],
      ['paket', 'aufgabe', '14:00', '14:30', 'Mathematik', 'geschafft', true],
      ['paket', 'lernen', '15:00', '15:30', 'Mathematik', 'offen', true],
      ['termin', 'sport', '16:30', '17:30', null, null, false],
      ['termin', 'spielen', '17:30', '18:30', null, null, false],
      ['paket', 'aufgabe', '18:30', '19:00', 'Deutsch', 'offen', false],
    ]);
    expect(wed?.blocks.find((b) => b.category === 'lernpaket')?.required).toBeNull();
    expect(wed?.exams.map((e) => [e.id, e.time])).toEqual([
      [EX_SU, '10:00'],
      [EX_EN, null],
    ]);
  });

  it('ursprüngliche Aufgaben mit Paketen und Status – unvollständige Woche bleibt vollständig', async () => {
    const week = await loadWeekbookWeek(db, KW49, opts(LATER));
    if (!week) throw new Error('keine Woche');
    expect(week.summary.status).toBe('vergangen');
    expect(week.assignments.map((a) => [a.subjectName, a.required, a.done])).toEqual([
      ['Deutsch', true, false],
      ['Mathematik', true, false],
      ['Mathematik', false, false],
    ]);
    const ma = week.assignments.find((a) => a.packages.some((p) => p.id === PKG_MA));
    expect(ma?.packages[0]).toMatchObject({ status: 'offen', plannedMinutes: 30, scheduled: { date: WED, startTime: '14:00', endTime: '14:30' } });
    expect(week.assignments.find((a) => !a.required)?.packages[0]?.scheduled).toBeNull();
    expect(week.exams.map((e) => e.id)).toEqual([EX_EN, EX_SU]);
    expect(week.plan).toMatchObject({ revision: 1, announcements: [] });
    expect(week.review.progress.requiredAssignments.open).toBe(2);
  });

  it('Reflexionen und Entdeckungen der Woche', async () => {
    await saveDailyReflection(db, WED, { helpedOptions: ['pause'] }, opts());
    await saveWeeklyReflection(db, KW49, { splitting: 5, nextWeekOptions: ['kleinere-pakete'] }, opts());
    await addOwnInsight(db, 'Morgens geht Lesen gut.', opts(WED, '2026-12-02T15:00:00.000Z'));
    await addOwnInsight(db, 'Andere Woche.', opts(WED, '2026-12-20T15:00:00.000Z'));
    const week = await loadWeekbookWeek(db, KW49, opts(LATER));
    expect(week?.dailyReflections.map((r) => [r.date, r.helpedOptions])).toEqual([[WED, ['pause']]]);
    expect(week?.weeklyReflection).toMatchObject({ splitting: 5, nextWeekOptions: ['kleinere-pakete'] });
    expect(week?.insights.map((i) => i.text)).toEqual(['Morgens geht Lesen gut.']);
  });

  it('funktioniert ohne Netz nur aus lokalen Schnappschüssen; liest nur', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', fetchSpy);
    const before = await dumpStores(db);
    const week = await loadWeekbookWeek(db, KW50, opts(LATER));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(week?.plan?.announcements).toEqual(['Am Freitag ist Vorlesetag.', 'Ausflug: Bitte warme Kleidung mitbringen.']);
    expect(week?.assignments.map((a) => a.description)).toEqual(plans.kw50r1().tasks.map((t) => t.description));
    expect(await dumpStores(db)).toEqual(before);
  });

  it('ungültige Woche → null; Woche ohne Plan → plan null', async () => {
    expect(await loadWeekbookWeek(db, 'KW', opts())).toBeNull();
    const w = await loadWeekbookWeek(db, '2026-KW45', opts());
    expect(w?.plan).toBeNull();
    expect(w?.review.hasData).toBe(false);
  });
});
