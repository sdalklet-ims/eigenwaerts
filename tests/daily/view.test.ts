// Abbildung der Tageslogik auf die View-Modelle von „Heute“ (Phase 6, Stufe 2). Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { loadDayView, saveDailyReflection, setItemStatus } from '../../src/features/daily/services';
import { DAILY_REFLECTION_ORDER, refKey } from '../../src/features/daily/logic';
import {
  answerLabel,
  openItemView,
  parseItemKey,
  progressViews,
  summaryItems,
  timelineViews,
} from '../../src/features/daily/state/view';
import { upcomingSchoolDays } from '../../src/features/daily/ui/RescheduleSheet';
import { loadDayData } from '../../src/features/daily/useDay';
import { EX_EN, EX_SU, FRI, PKG_DE, PKG_MA, PKG_MA_FREI, SAT, THU, WED, allStrings, expectFriendly, opts, planWednesday, seed } from './fixtures';

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

describe('Zeitleiste', () => {
  it('Hort mit eingerückten Paketen, Zeitmarke nur mit Beginn, Arbeit ohne Uhrzeit nicht in der Zeitleiste', async () => {
    const day = await loadDayView(db, WED, { now: { date: WED, time: '12:00' } });
    const views = timelineViews(day.timeline);
    expect(views.map((v) => v.kind)).toEqual(['schule', 'pruefung', 'hort', 'fest', 'freizeit', 'aufgabe']);
    const mark = views.find((v) => v.kind === 'pruefung');
    expect(mark).toMatchObject({ id: `arbeit:${EX_SU}`, timeLabel: '10:00' });
    expect(views.some((v) => v.id === `arbeit:${EX_EN}`)).toBe(false);
    expect(day.examHints.map((e) => e.examId)).toEqual([EX_EN]);
    const hort = views.find((v) => v.kind === 'hort');
    expect(hort?.timeLabel).toBe('13:00–16:00');
    expect(hort?.nested?.map((n) => [n.id, n.kind, n.status, n.timeLabel])).toEqual([
      [refKey({ type: 'assignmentPackage', id: PKG_MA }), 'aufgabe', 'offen', '14:00–14:30'],
      [refKey({ type: 'examLearningPackage', id: learnPkgId }), 'lernen', 'offen', '15:00–15:30'],
    ]);
    // Lernpaket: weder Pflicht noch freiwillig
    expect(hort?.nested?.[1]?.required).toBeUndefined();
    expect(hort?.nested?.[0]?.required).toBe(true);
  });

  it('Schlüssel der Pakete sind umkehrbar', () => {
    expect(parseItemKey(refKey({ type: 'assignmentPackage', id: PKG_MA }))).toEqual({ type: 'assignmentPackage', id: PKG_MA });
    expect(parseItemKey('examLearningPackage:a:b')).toEqual({ type: 'examLearningPackage', id: 'a:b' });
    expect(parseItemKey('eintrag:x')).toBeNull();
    expect(parseItemKey('kaputt')).toBeNull();
  });

  it('Fortschritt als Symbol + Zahl, kein Prozent', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    const day = await loadDayView(db, WED, { now: { date: WED, time: '12:00' } });
    const lines = progressViews(day.progress.lines);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      expect(['geschafft', 'offen']).toContain(l.status);
      expectFriendly(l.text);
    }
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });
});

describe('Offene Aufgaben', () => {
  it('„Zurück“ nur für eingeplante Pakete; Texte sachlich', async () => {
    // Samstag: alles vom Mittwoch ist vorbei; die freiwillige Aufgabe ist nicht eingeplant.
    const day = await loadDayView(db, SAT, { now: { date: SAT, time: '10:00' } });
    const views = [...day.open.required, ...day.open.optional].map(openItemView);
    const ma = views.find((v) => v.id === refKey({ type: 'assignmentPackage', id: PKG_MA }));
    const frei = views.find((v) => v.id === refKey({ type: 'assignmentPackage', id: PKG_MA_FREI }));
    expect(ma).toMatchObject({ required: true, canReturnToUnplanned: true });
    expect(ma?.whenLabel).toMatch(/War eingeplant: Mi 2\. Dez, 14:00 Uhr/);
    expect(frei).toMatchObject({ required: false, canReturnToUnplanned: false, whenLabel: 'Noch nicht eingeplant' });
    const de = views.find((v) => v.id === refKey({ type: 'assignmentPackage', id: PKG_DE }));
    expect(de?.deadlineNote).toBe('Abgabe war am Fr 4. Dez');
    for (const s of allStrings(views)) expectFriendly(s);
  });
});

describe('Reflexion', () => {
  it('Zusammenfassung nur aus echten Antworten, in Reihenfolge, mit Emoji', async () => {
    expect(summaryItems(null, DAILY_REFLECTION_ORDER)).toEqual([]);
    const r = await saveDailyReflection(db, WED, { satisfaction: 5, helpedOptions: ['pause', 'etwas-anderes'], helpedOtherText: 'Musik', workedMinutes: 75 }, opts());
    if (!r.ok || !r.reflection) throw new Error('nicht gespeichert');
    const items = summaryItems(r.reflection, DAILY_REFLECTION_ORDER);
    expect(items.map((i) => i.id)).toEqual(['satisfaction', 'helpedOptions', 'workedMinutes']);
    expect(items[0]).toMatchObject({ valueLabel: 'Zufrieden', symbol: '😊' });
    expect(items[1]?.valueLabel).toBe('Eine Pause, Etwas anderes: „Musik“');
    expect(items[2]?.valueLabel).toBe('ungefähr 1 Std 15 Min');
    for (const s of allStrings(items)) expectFriendly(s);
  });

  it('Lernort bleibt in der Zusammenfassung, auch wenn die Frage heute nicht dran ist', async () => {
    const r = await saveDailyReflection(db, WED, { location: 'hort' }, opts());
    if (!r.ok || !r.reflection) throw new Error('nicht gespeichert');
    const order = DAILY_REFLECTION_ORDER.filter((q) => q !== 'location');
    expect(summaryItems(r.reflection, order).map((i) => i.valueLabel)).toEqual(['Im Hort']);
  });

  it('älteres mood zählt als Zufriedenheit; keine Zahl → keine Aussage zur Arbeitszeit', async () => {
    const r = await saveDailyReflection(db, WED, { satisfaction: 1 }, opts());
    if (!r.ok || !r.reflection) throw new Error('nicht gespeichert');
    const legacy = { ...r.reflection, satisfaction: null, mood: 3 as const };
    expect(answerLabel('satisfaction', legacy)).toMatchObject({ text: 'Es ging', symbol: '😐' });
    expect(answerLabel('workedMinutes', legacy)).toBeNull();
  });
});

describe('Daten für die Sheets', () => {
  it('lädt Paket-Infos beider Arten und die Einträge', async () => {
    const data = await loadDayData(db, WED, { date: WED, time: '12:00' });
    expect(data.hw.get(PKG_MA)?.title).toMatch(/Mathematik/);
    expect(data.ex.get(learnPkgId)?.label).toBe('Einmaleins üben');
    const ev = data.hw.get(PKG_MA)?.pkg.calendarEventId;
    expect(ev && data.events.get(ev)?.date).toBe(WED);
  });

  it('Tagesauswahl: die nächsten Schultage ab heute', () => {
    expect(upcomingSchoolDays(WED)).toEqual([WED, THU, FRI, '2026-12-07', '2026-12-08']);
    expect(upcomingSchoolDays(SAT)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
  });
});
