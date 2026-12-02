import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAY_BOUNDS,
  canPlace,
  clampToDay,
  minutesToPixel,
  pixelToMinutes,
  pixelToSnappedMinutes,
  resizeEvent,
  rangeOf,
  moveEvent,
} from '../../src/features/calendar/logic';
import { T0, T1, TUESDAY, WEDNESDAY, ev, fixedClock, hort } from './fixtures';

const DAY_START = 7 * 60;
const PX = 96; // 96 px pro Stunde -> 48 px pro 30-Min-Rasterlinie, 24 px pro 15 Min

describe('Pixel <-> Minuten', () => {
  it('rechnet in beide Richtungen', () => {
    expect(pixelToMinutes(0, PX, DAY_START)).toBe(420);
    expect(pixelToMinutes(48, PX, DAY_START)).toBe(450);
    expect(minutesToPixel(450, PX, DAY_START)).toBe(48);
    expect(minutesToPixel(pixelToMinutes(123, PX, DAY_START), PX, DAY_START)).toBeCloseTo(123);
  });

  it('(6) zwischen zwei 30-Min-Linien landet ein Tipp auf der Viertelstunde', () => {
    expect(pixelToSnappedMinutes(24, PX, DAY_START)).toBe(435); // 07:15
    expect(pixelToSnappedMinutes(30, PX, DAY_START)).toBe(435);
    expect(pixelToSnappedMinutes(37, PX, DAY_START)).toBe(450);
  });
});

describe('clampToDay', () => {
  it('schiebt in den Tag und behält die Dauer', () => {
    expect(clampToDay({ start: 400, end: 430 }, DEFAULT_DAY_BOUNDS)).toEqual({ start: 420, end: 450 });
    expect(clampToDay({ start: 1190, end: 1220 }, DEFAULT_DAY_BOUNDS)).toEqual({ start: 1170, end: 1200 });
    expect(clampToDay({ start: 600, end: 630 }, DEFAULT_DAY_BOUNDS)).toEqual({ start: 600, end: 630 });
    expect(clampToDay({ start: 0, end: 1440 }, DEFAULT_DAY_BOUNDS)).toEqual({ start: 420, end: 1200 });
  });
});

describe('moveEvent', () => {
  const paket = ev('a', 'aufgabe', '13:00', '13:15');

  it('(7) verschiebt gerastert, immutabel, mit updatedAt der übergebenen Uhr', () => {
    const moved = moveEvent(paket, 37, WEDNESDAY, fixedClock());
    expect(moved).toMatchObject({ startTime: '13:30', endTime: '13:45', updatedAt: T1, date: WEDNESDAY });
    expect(moved).not.toBe(paket);
    expect(paket).toMatchObject({ startTime: '13:00', updatedAt: T0 });
  });

  it('verschiebt auf einen anderen Tag', () => {
    expect(moveEvent(paket, -60, TUESDAY, fixedClock())).toMatchObject({ date: TUESDAY, startTime: '12:00', endTime: '12:15' });
  });

  it('bleibt mit Tagesgrenzen im Tag', () => {
    expect(moveEvent(paket, -600, WEDNESDAY, fixedClock(), DEFAULT_DAY_BOUNDS)).toMatchObject({ startTime: '07:00', endTime: '07:15' });
    expect(moveEvent(paket, 600, WEDNESDAY, fixedClock(), DEFAULT_DAY_BOUNDS)).toMatchObject({ startTime: '19:45', endTime: '20:00' });
  });

  it('rastet auch krumme Ausgangszeiten ein, Dauer nie unter 15 Min', () => {
    const krumm = ev('k', 'aufgabe', '13:05', '13:12');
    const m = moveEvent(krumm, 0, WEDNESDAY, fixedClock());
    expect(m).toMatchObject({ startTime: '13:00', endTime: '13:15' });
  });

  it('funktioniert auch für Hort-Rahmen', () => {
    expect(moveEvent(hort('h', '12:30', '16:00'), 30, WEDNESDAY, fixedClock())).toMatchObject({ startTime: '13:00', endTime: '16:30' });
  });

  it('(7) Ergebnis eines Verschiebens lässt sich mit canPlace prüfen', () => {
    const schule = ev('s', 'schule', '08:00', '12:00');
    const moved = moveEvent(paket, -120, WEDNESDAY, fixedClock(), DEFAULT_DAY_BOUNDS);
    expect(canPlace(moved, [schule, paket], DEFAULT_DAY_BOUNDS).ok).toBe(false);
  });
});

describe('resizeEvent', () => {
  const block = ev('a', 'aufgabe', '13:00', '14:00');

  it('(7) ändert das Ende gerastert', () => {
    expect(resizeEvent(block, 'end', 14 * 60 + 20, fixedClock())).toMatchObject({ startTime: '13:00', endTime: '14:15', updatedAt: T1 });
    expect(block.endTime).toBe('14:00');
  });

  it('(7) ändert den Beginn gerastert', () => {
    expect(resizeEvent(block, 'start', 12 * 60 + 38, fixedClock())).toMatchObject({ startTime: '12:45', endTime: '14:00' });
  });

  it('Dauer wird nie kleiner als 15 Minuten', () => {
    expect(resizeEvent(block, 'end', 12 * 60, fixedClock())).toMatchObject({ startTime: '13:00', endTime: '13:15' });
    expect(resizeEvent(block, 'start', 15 * 60, fixedClock())).toMatchObject({ startTime: '13:45', endTime: '14:00' });
    for (let m = 0; m <= 1440; m += 7) {
      for (const edge of ['start', 'end'] as const) {
        const r = rangeOf(resizeEvent(block, edge, m, fixedClock(), DEFAULT_DAY_BOUNDS));
        expect(r.end - r.start).toBeGreaterThanOrEqual(15);
        expect(r.start % 15).toBe(0);
        expect(r.end % 15).toBe(0);
        expect(r.start).toBeGreaterThanOrEqual(420);
        expect(r.end).toBeLessThanOrEqual(1200);
      }
    }
  });

  it('bleibt in den Tagesgrenzen', () => {
    expect(resizeEvent(block, 'end', 23 * 60, fixedClock(), DEFAULT_DAY_BOUNDS).endTime).toBe('20:00');
    expect(resizeEvent(block, 'start', 5 * 60, fixedClock(), DEFAULT_DAY_BOUNDS).startTime).toBe('07:00');
  });
});
