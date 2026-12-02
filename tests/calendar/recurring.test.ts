import { describe, expect, it } from 'vitest';
import {
  expandRecurring,
  materializeOccurrence,
  mondayOf,
  occurrenceId,
  occurrenceToHort,
  weekDates,
  weekdayOf,
} from '../../src/features/calendar/logic';
import { MONDAY, T0, T1, TUESDAY, counterIds, fixedClock, series } from './fixtures';

describe('Wochentage', () => {
  it('bestimmt ISO-Wochentag und Montag', () => {
    expect(weekdayOf(MONDAY)).toBe(1);
    expect(weekdayOf('2026-12-06')).toBe(7);
    expect(weekdayOf('2026-02-30')).toBeNull();
    expect(mondayOf('2026-12-03')).toBe(MONDAY);
    expect(weekDates(MONDAY)).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
    expect(weekDates('kaputt')).toEqual([]);
  });
});

describe('expandRecurring', () => {
  it('liefert die Vorkommen der Woche an den Wochentagen', () => {
    const schule = series('serie:schule', {
      title: 'Schule', kind: 'schule', weekdays: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '12:15',
    });
    const sport = series('serie:sport'); // dienstags
    const result = expandRecurring([sport, schule], MONDAY);
    expect(result).toHaveLength(6);
    expect(result.filter((e) => e.recurringEventId === 'serie:schule').map((e) => e.date)).toEqual(weekDates(MONDAY).slice(0, 5));
    const tue = result.filter((e) => e.date === TUESDAY);
    expect(tue.map((e) => e.title)).toEqual(['Schule', 'Schwimmen']); // nach Startzeit sortiert
    expect(tue[1]).toMatchObject({
      id: occurrenceId('serie:sport', TUESDAY), startTime: '15:00', endTime: '16:00', collisionClass: 'exklusiv', updatedAt: T0,
    });
  });

  it('berücksichtigt Wochenende (6/7), wenn gewünscht', () => {
    const r = expandRecurring([series('s', { weekdays: [6, 7] })], MONDAY);
    expect(r.map((e) => e.date)).toEqual(['2026-12-05', '2026-12-06']);
  });

  it('normalisiert einen beliebigen Tag der Woche auf Montag', () => {
    expect(expandRecurring([series('s')], '2026-12-04').map((e) => e.date)).toEqual([TUESDAY]);
  });

  it('lässt inaktive, noch nicht gültige und abgelaufene Serien aus', () => {
    expect(expandRecurring([series('s', { active: false })], MONDAY)).toEqual([]);
    expect(expandRecurring([series('s', { validFrom: '2026-12-02' })], MONDAY)).toEqual([]);
    expect(expandRecurring([series('s', { validUntil: '2026-11-30' })], MONDAY)).toEqual([]);
    // Grenzen inklusive
    expect(expandRecurring([series('s', { validFrom: TUESDAY, validUntil: TUESDAY })], MONDAY)).toHaveLength(1);
  });

  it('lässt Ausnahmedaten aus', () => {
    expect(expandRecurring([series('s', { exceptionDates: [TUESDAY] })], MONDAY)).toEqual([]);
  });

  it('unterdrückt Vorkommen, die bereits als konkreter Eintrag existieren', () => {
    const r = expandRecurring([series('s')], MONDAY, { concreteEvents: [{ recurringEventId: 's', date: TUESDAY }] });
    expect(r).toEqual([]);
  });

  it('wandelt ein Hort-Vorkommen in einen HortContainer', () => {
    const [occ] = expandRecurring(
      [series('serie:hort', { title: 'Hort', kind: 'hort', collisionClass: 'rahmen', startTime: '12:30', endTime: '16:00' })],
      MONDAY,
    );
    expect(occ).toBeDefined();
    const h = occurrenceToHort(occ!);
    expect(h).toMatchObject({ date: TUESDAY, startTime: '12:30', endTime: '16:00', recurringEventId: 'serie:hort' });
  });
});

describe('materializeOccurrence (Ausnahme eines Serientermins)', () => {
  it('ersetzt ein Vorkommen, ohne die Serie zu ändern', () => {
    const original = series('serie:sport');
    const frozen = structuredClone(original);
    const res = materializeOccurrence(original, TUESDAY, {
      clock: fixedClock(),
      makeId: counterIds(),
      changes: { startTime: '16:00', endTime: '17:00' },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // Eingabe unverändert
    expect(original).toEqual(frozen);
    // Regel der Serie unverändert, nur Datumsausnahme ergänzt
    const { exceptionDates, updatedAt, ...rule } = res.series;
    const { exceptionDates: _e, updatedAt: _u, ...originalRule } = frozen;
    expect(rule).toEqual(originalRule);
    expect(exceptionDates).toEqual([TUESDAY]);
    expect(updatedAt).toBe(T1);
    // konkreter Eintrag
    expect(res.event).toMatchObject({
      id: 'termin:test-1', recurringEventId: 'serie:sport', date: TUESDAY, startTime: '16:00', endTime: '17:00',
      createdAt: T1, updatedAt: T1, collisionClass: 'exklusiv',
    });
    // Woche: das Vorkommen ist ersetzt, andere Wochen unberührt
    expect(expandRecurring([res.series], MONDAY)).toEqual([]);
    expect(expandRecurring([res.series], '2026-12-07').map((e) => e.date)).toEqual(['2026-12-08']);
  });

  it('lehnt Tage ab, an denen die Serie nicht stattfindet', () => {
    const res = materializeOccurrence(series('s'), MONDAY, { clock: fixedClock(), makeId: counterIds() });
    expect(res).toEqual({ ok: false, reason: 'not_an_occurrence' });
  });
});
