// Wochenrückblick (§18). Fantasiedaten aus tests/daily/fixtures.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { saveDailyReflection, setItemStatus } from '../../src/features/daily/services';
import { loadWeekReview, saveWeeklyReflection } from '../../src/features/weekbook/services';
import { buildWeekReview, weekRangeOf, weekStatusOf } from '../../src/features/weekbook/logic';
import { KW49, PKG_DE, PKG_MA, PKG_MA_FREI, THU, WED, dumpStores, opts, planWednesday, seed } from '../daily/fixtures';

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

describe('Wochenrückblick', () => {
  it('Pflicht erledigt/offen, freiwillig getrennt, nach Fach – nur Zahlen, kein Prozent', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    const r = await loadWeekReview(db, KW49, opts(WED));
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.status).toBe('laufend');
    expect(r.progress.requiredAssignments).toEqual({ total: 2, done: 1, open: 1 });
    expect(r.progress.optionalAssignments).toEqual({ total: 1, done: 0, open: 1 });
    expect(r.progress.lines).toEqual([
      '1 von 2 Pflichtaufgaben geschafft',
      'Noch 1 Pflichtaufgabe offen',
      '0 von 1 freiwilligen Aufgabe geschafft',
    ]);
    expect(r.subjects.map((s) => s.text)).toEqual(['Deutsch: 0 von 1 Aufgabe geschafft', 'Mathematik: 1 von 2 Aufgaben geschafft']);
    expect(r.subjects.find((s) => s.subject === 'Mathematik')).toMatchObject({ required: { total: 1, done: 1 }, optional: { total: 1, done: 0 } });
    expect(JSON.stringify(r)).not.toContain('%');
  });

  it('Verteilung über die Wochentage und Lernpakete aus dem Kalender', async () => {
    await setItemStatus(db, { type: 'examLearningPackage', id: learnPkgId }, 'geschafft', opts());
    const r = await loadWeekReview(db, KW49, opts(WED));
    if (!r) throw new Error('kein Rückblick');
    expect(r.days.map((d) => d.label)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    const wed = r.days[2];
    expect(wed).toMatchObject({ date: WED, plannedPackages: 3, donePackages: 1, plannedMinutes: 90, text: 'Mi: 3 Pakete eingeplant, 1 geschafft' });
    expect(r.days.filter((d) => d.date !== WED).every((d) => d.plannedPackages === 0 && d.text === null)).toBe(true);
    expect(r.progress.learningPackages).toMatchObject({ total: 1, geschafft: 1 });
    // das freiwillige Paket liegt nicht im Kalender
    expect(r.unscheduledPackages).toBe(1);
  });

  it('geplante vs. angegebene Zeit nur mit echten Angaben', async () => {
    let r = await loadWeekReview(db, KW49, opts(WED));
    expect(r?.time).toMatchObject({ plannedMinutes: 90, plannedCount: 3, reportedMinutes: null, reportedDays: 0, lines: ['Geplant: 1 Std 30 Min'] });
    await saveDailyReflection(db, WED, { workedMinutes: 50 }, opts(WED));
    await saveDailyReflection(db, THU, { packageMinutes: [{ ref: { type: 'assignmentPackage', id: PKG_DE }, minutes: 20 }] }, opts(THU));
    r = await loadWeekReview(db, KW49, opts(THU));
    expect(r?.time).toMatchObject({ reportedMinutes: 70, reportedDays: 2, plannedMinutesOnReportedDays: 90 });
    expect(r?.time.lines).toEqual(['Geplant: 1 Std 30 Min', 'An 2 Tagen angegeben: ungefähr 1 Std 10 Min']);
    expect(r?.days[3]?.reportedMinutes).toBe(20);
    expect(r?.dailyReflectionCount).toBe(2);
  });

  it('Lernorte: geplant und angegeben getrennt', async () => {
    let r = await loadWeekReview(db, KW49, opts(WED));
    expect(r?.locations?.plannedCounts).toEqual({ hort: 2, zuhause: 1 });
    expect(r?.locations?.plannedLines).toEqual(['Eingeplant im Hort: 2 Pakete', 'Eingeplant zu Hause: 1 Paket']);
    expect(r?.locations?.reportedLines).toEqual([]);
    await saveDailyReflection(db, WED, { location: 'zuhause' }, opts(WED));
    r = await loadWeekReview(db, KW49, opts(WED));
    expect(r?.locations?.reportedCounts.zuhause).toBe(1);
    expect(r?.locations?.reportedLines).toEqual(['Zu Hause gelernt: 1 Tag']);
  });

  it('enthält die Wochenreflexion; liest nur (ändert nichts)', async () => {
    await saveWeeklyReflection(db, KW49, { satisfaction: 3 }, opts(WED));
    const before = await dumpStores(db);
    const r = await loadWeekReview(db, KW49, opts(WED));
    expect(r?.weeklyReflection).toMatchObject({ satisfaction: 3, freeTime: null });
    expect(await dumpStores(db)).toEqual(before);
  });

  it('auch für vergangene, leere und künftige Wochen', async () => {
    const past = await loadWeekReview(db, KW49, opts('2027-02-01'));
    expect(past?.status).toBe('vergangen');
    expect(past?.progress.requiredAssignments.total).toBe(2);
    const empty = await loadWeekReview(db, '2026-KW45', opts(WED));
    expect(empty).toMatchObject({ hasData: false, emptyText: 'Für diese Woche gibt es noch keine Einträge.' });
    expect(empty?.progress.lines).toEqual([]);
    expect(empty?.time.lines).toEqual([]);
    expect(await loadWeekReview(db, 'kaputt', opts())).toBeNull();
    const range = weekRangeOf('2026-KW50');
    expect(range && weekStatusOf(range, WED)).toBe('kommend');
  });

  it('gestrichene Aufgaben zählen nicht (rein, ohne Datenbank)', async () => {
    const assignments = await db.getAll('assignments');
    const assignmentPackages = await db.getAll('assignmentPackages');
    const withdrawn = assignments.map((a) => (a.id.endsWith('DE-01') ? { ...a, withdrawn: { weekId: KW49, revision: 2, at: WED } } : a));
    const r = buildWeekReview({
      weekId: KW49,
      today: WED,
      assignments: withdrawn,
      assignmentPackages,
      examPackages: [],
      exams: [],
      subjects: [],
      events: [],
      dailyReflections: [],
      weeklyReflection: null,
      locations: null,
    });
    expect(r?.progress.requiredAssignments).toEqual({ total: 1, done: 0, open: 1 });
    expect(r?.subjects.map((x) => x.subject)).toEqual(['Mathematik']);
    // nicht eingeplant: Mathe (Pflicht) und Mathe (freiwillig); das gestrichene Deutsch-Paket zählt nicht
    expect(r?.unscheduledPackages).toBe(2);
    expect(r?.locations).toBeNull();
    expect(assignmentPackages.some((p) => p.id === PKG_MA_FREI)).toBe(true);
  });
});
