import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { exportAll, importAll, validateBackup, type EigenwaertsDatabase } from '../../src/storage';
import {
  dismissReflectionOffer,
  getDailyReflection,
  getReflectionDismissedOn,
  listDailyReflections,
  loadDayView,
  loadLearningLocations,
  saveDailyReflection,
  setItemStatus,
} from '../../src/features/daily/services';
import {
  DAILY_REFLECTION_ORDER,
  DAILY_REFLECTION_QUESTIONS,
  DAILY_REFLECTION_TEXTS,
  PACKAGE_SIZE_NOTE,
  PLAN_ACTUAL_NOTE,
  REFLECTION_OFFER_TEXTS,
  comparePlannedActual,
  dailyQuestionsFor,
  dailyReflectionId,
  effectiveSatisfaction,
  isLocationQuestionDue,
  isReflectionOffered,
  normalizeDailyReflection,
  type DayPackageItem,
} from '../../src/features/daily/logic';
import { SCHEMA_VERSIONS, type DailyReflection } from '../../src/types';
import { PKG_DE, PKG_MA, T0, THU, WED, allStrings, dumpStores, expectFriendly, opts, planWednesday, seed } from './fixtures';

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

function legacy(date: string, extra: Partial<DailyReflection> = {}): DailyReflection {
  return {
    id: `tag:${date}`,
    schemaVersion: SCHEMA_VERSIONS.dailyReflection,
    createdAt: T0,
    updatedAt: T0,
    date,
    mood: 4,
    wentWell: 'Gleich angefangen.',
    wasHard: null,
    helpedMe: null,
    packageIds: [],
    ...extra,
  };
}

describe('Tägliche Selbstreflexion (§17)', () => {
  it('Überspringen speichert nichts; eine ganz leere Reflexion wird nicht angelegt', async () => {
    expect(await saveDailyReflection(db, WED, {}, opts())).toEqual({ ok: true, saved: false, reflection: null });
    expect(await saveDailyReflection(db, WED, { satisfaction: undefined, location: undefined }, opts())).toMatchObject({ saved: false });
    expect(await saveDailyReflection(db, WED, { satisfaction: null, helpedOptions: [], workedMinutes: null }, opts())).toMatchObject({ saved: false });
    expect(await db.count('dailyReflections')).toBe(0);
  });

  it('eine Reflexion je Tag: id-stabil, ergänzbar, idempotent', async () => {
    const first = await saveDailyReflection(db, WED, { satisfaction: 5 }, opts());
    expect(first).toMatchObject({ ok: true, saved: true });
    expect(first.ok && first.reflection?.id).toBe(dailyReflectionId(WED));
    const second = await saveDailyReflection(db, WED, { difficulty: 'mittel', helpedOptions: ['ruhe', 'pause'] }, opts(WED, '2026-12-02T18:00:00.000Z'));
    expect(second.ok && second.reflection).toMatchObject({ satisfaction: 5, difficulty: 'mittel', helpedOptions: ['pause', 'ruhe'], updatedAt: '2026-12-02T18:00:00.000Z' });
    const again = await saveDailyReflection(db, WED, { difficulty: 'mittel' }, opts(WED, '2026-12-02T19:00:00.000Z'));
    expect(again).toMatchObject({ ok: true, saved: false });
    expect(again.ok && again.reflection?.updatedAt).toBe('2026-12-02T18:00:00.000Z');
    expect(await db.count('dailyReflections')).toBe(1);
    expect((await getDailyReflection(db, WED))?.difficulty).toBe('mittel');
  });

  it('(16) Reflexion ist unabhängig vom Erledigungsstand möglich', async () => {
    // nichts abgehakt
    expect((await saveDailyReflection(db, WED, { planWorked: 'teilweise' }, opts())).ok).toBe(true);
    // alles abgehakt
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts(THU));
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_DE }, 'geschafft', opts(THU));
    expect((await saveDailyReflection(db, THU, { planWorked: 'gut' }, opts(THU))).ok).toBe(true);
    // Tag ganz ohne Pakete
    expect((await saveDailyReflection(db, '2026-12-01', { satisfaction: 3 }, opts(THU))).ok).toBe(true);
  });

  it('keine negative Selbsteinschätzung hat Folgen: nur der Reflexionsdatensatz ändert sich', async () => {
    const before = await dumpStores(db, ['dailyReflections']);
    const r = await saveDailyReflection(
      db,
      WED,
      {
        satisfaction: 1,
        difficulty: 'schwierig',
        planWorked: 'nicht-so-gut',
        helpNeeded: 'viel',
        helpedOptions: ['weiss-nicht'],
        tomorrowDifferent: 'weiss-nicht',
        workedMinutes: 120,
      },
      opts(),
    );
    expect(r.ok).toBe(true);
    expect(await dumpStores(db, ['dailyReflections'])).toEqual(before);
    const day = await loadDayView(db, WED, { now: { date: WED, time: '20:00' } });
    expect(day.packages.map((p) => [p.ref.id, p.startTime, p.status])).toEqual([
      [PKG_MA, '14:00', 'offen'],
      [learnPkgId, '15:00', 'offen'],
      [PKG_DE, '18:30', 'offen'],
    ]);
    expect(await dumpStores(db, ['dailyReflections'])).toEqual(before);
  });

  it('ungültige Antworten, Zukunft und Freitext-Regeln', async () => {
    const bad = await saveDailyReflection(db, WED, { difficulty: 'mega' as never }, opts());
    expect(bad.ok).toBe(false);
    expect((await saveDailyReflection(db, WED, { workedMinutes: -5 }, opts())).ok).toBe(false);
    expect((await saveDailyReflection(db, WED, { workedMinutes: 12.5 }, opts())).ok).toBe(false);
    expect((await saveDailyReflection(db, WED, { satisfaction: 7 as never }, opts())).ok).toBe(false);
    const future = await saveDailyReflection(db, THU, { satisfaction: 5 }, opts(WED));
    expect(future.ok).toBe(false);
    expect(await db.count('dailyReflections')).toBe(0);

    const other = await saveDailyReflection(db, WED, { helpedOptions: ['mama-papa'], helpedOtherText: 'Musik hören' }, opts());
    expect(other.ok && other.reflection?.helpedOtherText).toBeNull();
    const withOther = await saveDailyReflection(db, WED, { helpedOptions: ['mama-papa', 'etwas-anderes'], helpedOtherText: '  Musik hören ' }, opts());
    expect(withOther.ok && withOther.reflection?.helpedOtherText).toBe('Musik hören');
    const tomorrow = await saveDailyReflection(db, WED, { tomorrowDifferent: 'etwas-anderes', tomorrowOtherText: 'Am Tisch arbeiten' }, opts());
    expect(tomorrow.ok && tomorrow.reflection?.tomorrowOtherText).toBe('Am Tisch arbeiten');
    const changed = await saveDailyReflection(db, WED, { tomorrowDifferent: 'genauso' }, opts());
    expect(changed.ok && changed.reflection?.tomorrowOtherText).toBeNull();
  });

  it('Arbeitszeit je Paket: setzen, ändern, entfernen (andere bleiben)', async () => {
    const ma = { type: 'assignmentPackage', id: PKG_MA } as const;
    const de = { type: 'assignmentPackage', id: PKG_DE } as const;
    await saveDailyReflection(db, WED, { packageMinutes: [{ ref: ma, minutes: 40 }, { ref: de, minutes: 20 }] }, opts());
    await saveDailyReflection(db, WED, { packageMinutes: [{ ref: ma, minutes: 35 }] }, opts());
    let r = await getDailyReflection(db, WED);
    expect(r?.packageMinutes).toEqual([
      { ref: ma, minutes: 35 },
      { ref: de, minutes: 20 },
    ].sort((a, b) => a.ref.id.localeCompare(b.ref.id)));
    await saveDailyReflection(db, WED, { packageMinutes: [{ ref: de, minutes: null }] }, opts());
    r = await getDailyReflection(db, WED);
    expect(r?.packageMinutes).toEqual([{ ref: ma, minutes: 35 }]);
  });

  it('Altbestand ohne neue Felder bleibt gültig und wird ergänzt (gleiche ID, kein Doppel)', async () => {
    await db.put('dailyReflections', legacy(WED));
    const read = await getDailyReflection(db, WED);
    expect(read?.id).toBe(`tag:${WED}`);
    const norm = normalizeDailyReflection(read as DailyReflection);
    expect(norm).toMatchObject({ satisfaction: null, helpedOptions: [], packageMinutes: [], location: null });
    expect(effectiveSatisfaction(norm)).toBe(4);
    const saved = await saveDailyReflection(db, WED, { satisfaction: 5 }, opts());
    expect(saved.ok && saved.reflection).toMatchObject({ id: `tag:${WED}`, mood: 4, wentWell: 'Gleich angefangen.', satisfaction: 5 });
    expect(await db.count('dailyReflections')).toBe(1);
    expect((await listDailyReflections(db, { from: '2026-11-30', to: '2026-12-06' })).map((r) => r.id)).toEqual([`tag:${WED}`]);
  });

  it('listDailyReflections: Zeitraum, je Tag eine, aufsteigend', async () => {
    await saveDailyReflection(db, WED, { satisfaction: 3 }, opts(THU));
    await saveDailyReflection(db, '2026-12-01', { satisfaction: 5 }, opts(THU));
    await saveDailyReflection(db, '2026-11-20', { satisfaction: 5 }, opts(THU));
    expect((await listDailyReflections(db, { from: '2026-11-30', to: THU })).map((r) => r.date)).toEqual(['2026-12-01', WED]);
    expect(await listDailyReflections(db, { from: THU, to: WED })).toEqual([]);
  });
});

describe('gelegentliche Lernort-Frage (deterministisch)', () => {
  const r = (date: string, location: DailyReflection['location'] = null) => ({ date, location });

  it('erster Reflexionstag fragt; danach höchstens jeden 3. Reflexionstag', () => {
    expect(isLocationQuestionDue(WED, [])).toBe(true);
    expect(isLocationQuestionDue(WED, [r('2026-12-01')])).toBe(false);
    expect(isLocationQuestionDue(WED, [r('2026-11-28'), r('2026-12-01')])).toBe(false);
    expect(isLocationQuestionDue(WED, [r('2026-11-27'), r('2026-11-28'), r('2026-12-01')])).toBe(true);
  });

  it('kein zweites Mal, solange in den 7 Tagen davor ein Lernort angegeben wurde', () => {
    const three = [r('2026-11-25', 'hort'), r('2026-11-27'), r('2026-12-01')];
    expect(isLocationQuestionDue(WED, three)).toBe(false);
    expect(isLocationQuestionDue('2026-12-03', [r('2026-11-25', 'hort'), r('2026-11-27'), r('2026-12-01')])).toBe(true);
  });

  it('heutige Angabe bleibt sichtbar (änderbar); gleiche Eingaben → gleiches Ergebnis', () => {
    expect(isLocationQuestionDue(WED, [r('2026-12-01'), r(WED, 'zuhause')])).toBe(true);
    const input = [r('2026-11-27'), r('2026-12-01')];
    expect(dailyQuestionsFor(WED, input)).toEqual(dailyQuestionsFor(WED, input));
    expect(dailyQuestionsFor(WED, input)).not.toContain('location');
    expect(dailyQuestionsFor(WED, [])).toEqual([...DAILY_REFLECTION_ORDER]);
  });

  it('der Datensatz des Tages selbst zählt nicht als früherer Reflexionstag (stabil während des Tages)', async () => {
    let day = await loadDayView(db, WED, { now: { date: WED, time: '20:00' } });
    expect(day.questions).toContain('location');
    await saveDailyReflection(db, WED, { satisfaction: 5 }, opts());
    day = await loadDayView(db, WED, { now: { date: WED, time: '20:00' } });
    expect(day.questions).toContain('location');
  });
});

describe('Angebot der Reflexion', () => {
  const pkg = (endTime: string, status: DayPackageItem['status'] = 'offen') => ({ endTime, status }) as DayPackageItem;
  const view = (packages: DayPackageItem[]) => ({ date: WED, packages });

  it('nach dem letzten Block oder sobald ein Paket geschafft ist; nie für andere Tage', () => {
    const v = view([pkg('14:30'), pkg('18:30')]);
    expect(isReflectionOffered(v, { date: WED, time: '15:00' })).toMatchObject({ offered: false, reason: 'noch-nicht', manualAvailable: true });
    expect(isReflectionOffered(v, { date: WED, time: '18:30' })).toMatchObject({ offered: true, reason: 'nach-letztem-block' });
    expect(isReflectionOffered(view([pkg('14:30', 'geschafft'), pkg('18:30')]), { date: WED, time: '15:00' })).toMatchObject({ offered: true, reason: 'paket-geschafft' });
    expect(isReflectionOffered(v, { date: WED, time: null })).toMatchObject({ offered: false });
    expect(isReflectionOffered(v, { date: THU, time: '10:00' })).toMatchObject({ offered: false, reason: 'nicht-heute', manualAvailable: true });
    expect(isReflectionOffered(v, { date: '2026-12-01', time: '10:00' })).toMatchObject({ offered: false, manualAvailable: false });
  });

  it('ohne Pakete kein Angebot, aber manuell möglich; vorhandene Reflexion → kein Angebot', () => {
    expect(isReflectionOffered(view([]), { date: WED, time: '20:00' })).toMatchObject({ offered: false, reason: 'keine-pakete', manualAvailable: true });
    const existing = { ...legacy(WED), mood: null, wentWell: null, satisfaction: 5 } as DailyReflection;
    expect(isReflectionOffered(view([pkg('14:30', 'geschafft')]), { date: WED, time: '20:00' }, { reflection: existing })).toMatchObject({ offered: false, reason: 'vorhanden' });
  });

  it('„Nicht jetzt“ gilt für den Tag (gespeichert), am nächsten Tag wieder normal', async () => {
    let day = await loadDayView(db, WED, { now: { date: WED, time: '19:00' } });
    expect(day.offer).toMatchObject({ offered: true, reason: 'nach-letztem-block' });
    await dismissReflectionOffer(db, WED, opts());
    await dismissReflectionOffer(db, WED, opts()); // idempotent
    expect(await getReflectionDismissedOn(db)).toBe(WED);
    day = await loadDayView(db, WED, { now: { date: WED, time: '19:30' } });
    expect(day.offer).toMatchObject({ offered: false, reason: 'zurueckgestellt', manualAvailable: true });
    // manuell trotzdem möglich
    expect((await saveDailyReflection(db, WED, { satisfaction: 3 }, opts())).ok).toBe(true);
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'offen', opts());
    const settings = await db.get('settings', 'einstellungen');
    expect(settings).toMatchObject({ dayStart: '07:00', dayEnd: '20:00', dailyReflectionDismissedOn: WED });
  });
});

describe('Plan vs. Ist (neutral)', () => {
  it('liefert nur Zahlen und neutrale Zeilen; ohne Angabe keine Aussage', async () => {
    let day = await loadDayView(db, WED, { now: { date: WED, time: '20:00' } });
    expect(day.plannedActual).toMatchObject({ plannedMinutes: 90, plannedCount: 3, actualMinutes: null, differenceMinutes: null, lines: ['Geplant: 1 Std 30 Min'] });
    await saveDailyReflection(db, WED, { workedMinutes: 105 }, opts());
    day = await loadDayView(db, WED, { now: { date: WED, time: '20:00' } });
    expect(day.plannedActual).toMatchObject({ actualMinutes: 105, actualSource: 'tag', differenceMinutes: 15, lines: ['Geplant: 1 Std 30 Min', 'Gearbeitet: ungefähr 1 Std 45 Min'], note: PLAN_ACTUAL_NOTE });
    for (const t of allStrings(day.plannedActual)) expectFriendly(t);
  });

  it('ohne Tageszeit zählen die Paket-Angaben; kein Paket → keine Differenz', () => {
    const v = { date: WED, packages: [{ ref: { type: 'assignmentPackage', id: 'p1' }, title: 'Mathe', plannedMinutes: 30 } as DayPackageItem] };
    const res = comparePlannedActual(v, { workedMinutes: null, packageMinutes: [{ ref: { type: 'assignmentPackage', id: 'p1' }, minutes: 20 }] });
    expect(res).toMatchObject({ actualMinutes: 20, actualSource: 'pakete', differenceMinutes: -10, rows: [{ actualMinutes: 20, plannedMinutes: 30 }] });
    expect(comparePlannedActual({ date: WED, packages: [] }, { workedMinutes: 30 })).toMatchObject({ differenceMinutes: null, lines: ['Gearbeitet: ungefähr 30 Min'] });
    expect(comparePlannedActual({ date: WED, packages: [] }, null)).toMatchObject({ actualMinutes: null, lines: [] });
  });
});

describe('Lernort: geplant und angegeben getrennt', () => {
  it('geplant aus dem Kalender (Hort-Serie), angegeben nur aus Reflexionen', async () => {
    let loc = await loadLearningLocations(db, { from: '2026-11-30', to: '2026-12-06' });
    expect(loc.plannedCounts).toEqual({ hort: 2, zuhause: 1 });
    expect(loc.reported).toEqual([]); // nichts erfunden
    await saveDailyReflection(db, WED, { location: 'beides' }, opts());
    await saveDailyReflection(db, '2026-12-01', { satisfaction: 3 }, opts());
    loc = await loadLearningLocations(db, { from: '2026-11-30', to: '2026-12-06' });
    expect(loc.reported).toEqual([{ date: WED, location: 'beides' }]);
    expect(loc.reportedCounts).toEqual({ hort: 0, zuhause: 0, beides: 1, 'weiss-nicht': 0 });
    expect((await loadLearningLocations(db, { from: '2026-12-07', to: '2026-12-13' })).planned).toEqual([]);
  });
});

describe('Datensicherung und Alt-Daten', () => {
  it('Round-Trip mit neuen Feldern und Altbestand; Einstellungen mit dismiss', async () => {
    await db.put('dailyReflections', legacy('2026-12-01'));
    await saveDailyReflection(
      db,
      WED,
      {
        satisfaction: 5,
        difficulty: 'leicht',
        planWorked: 'gut',
        helpNeeded: 'etwas',
        helpedOptions: ['nachfragen', 'etwas-anderes'],
        helpedOtherText: 'Musik',
        location: 'hort',
        workedMinutes: 45,
        packageMinutes: [{ ref: { type: 'examLearningPackage', id: learnPkgId }, minutes: 25 }],
        tomorrowDifferent: 'frueher-anfangen',
      },
      opts(),
    );
    await dismissReflectionOffer(db, WED, opts());
    const backup = await exportAll(db, '2026-12-02T20:00:00.000Z');
    expect(validateBackup(JSON.parse(JSON.stringify(backup))).ok).toBe(true);

    const other = await freshDb();
    const result = await importAll(other, JSON.parse(JSON.stringify(backup)));
    expect(result.ok).toBe(true);
    expect(await other.getAll('dailyReflections')).toEqual(await db.getAll('dailyReflections'));
    expect(await other.getAll('settings')).toEqual(await db.getAll('settings'));
    expect((await getDailyReflection(other, WED))?.packageMinutes).toHaveLength(1);
    expect((await getDailyReflection(other, '2026-12-01'))?.satisfaction).toBeUndefined();
  });

  it('Sicherung ohne die neuen Felder (älterer Stand) ist gültig und lesbar', async () => {
    const backup = await exportAll(db, '2026-12-02T20:00:00.000Z');
    backup.stores.dailyReflections = [legacy(WED) as unknown as Record<string, unknown>];
    const other = await freshDb();
    expect((await importAll(other, backup)).ok).toBe(true);
    const day = await loadDayView(other, WED, { now: { date: WED, time: '20:00' } });
    expect(day.reflection?.id).toBe(`tag:${WED}`);
    expect(day.offer.reason).toBe('vorhanden');
    expect(day.plannedActual.actualMinutes).toBeNull();
  });
});

describe('Texte', () => {
  it('alle Fragen/Optionen mit IDs, kurz, kindgerecht, ohne Druck; Hilfe holen nie negativ', () => {
    for (const id of DAILY_REFLECTION_ORDER) expect(DAILY_REFLECTION_QUESTIONS[id].id).toBe(id);
    const strings = [...allStrings(DAILY_REFLECTION_QUESTIONS), ...allStrings(DAILY_REFLECTION_TEXTS), ...allStrings(REFLECTION_OFFER_TEXTS), PACKAGE_SIZE_NOTE, PLAN_ACTUAL_NOTE];
    for (const s of strings) expectFriendly(s);
    expect(DAILY_REFLECTION_QUESTIONS.helpedOptions.options.find((o) => o.id === 'mama-papa')?.label).toBe('Mama oder Papa');
    const help = allStrings(DAILY_REFLECTION_QUESTIONS.helpNeeded).join(' ').toLowerCase();
    for (const w of ['nicht allein', 'schwach', 'brauchst du nicht', 'schaffst du nicht', 'nicht können']) expect(help).not.toContain(w);
    expect(DAILY_REFLECTION_QUESTIONS.satisfaction.options.map((o) => o.value)).toEqual([1, 3, 5]);
  });
});
