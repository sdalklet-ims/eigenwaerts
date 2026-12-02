import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAY_BOUNDS,
  GRID_STEP_MINUTES,
  VISIBLE_GRID_MINUTES,
  durationMinutes,
  formatDurationShort,
  formatTimeRange,
  isOnGrid,
  isWithinDay,
  makeDayBounds,
  minutesToTime,
  parseTimeOfDay,
  rangeContains,
  rangesOverlap,
  snapMinutes,
  timeToMinutes,
  unionMinutes,
} from '../../src/features/calendar/logic';

describe('Uhrzeiten', () => {
  it('wandelt HH:MM in Minuten und zurück', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('07:15')).toBe(435);
    expect(timeToMinutes('23:59')).toBe(1439);
    expect(timeToMinutes('24:00')).toBe(1440);
    expect(minutesToTime(435)).toBe('07:15');
    expect(minutesToTime(0)).toBe('00:00');
    expect(minutesToTime(1440)).toBe('24:00');
    for (let m = 0; m <= 1440; m += 15) expect(timeToMinutes(minutesToTime(m))).toBe(m);
  });

  it('lehnt ungültige Uhrzeiten ab', () => {
    for (const bad of ['7:00', '24:01', '12:60', '25:00', 'ab:cd', '', '12:3']) {
      expect(parseTimeOfDay(bad)).toBeNull();
    }
    expect(() => timeToMinutes('99:99')).toThrow(RangeError);
    expect(() => minutesToTime(-1)).toThrow(RangeError);
    expect(() => minutesToTime(1441)).toThrow(RangeError);
    expect(() => minutesToTime(10.5)).toThrow(RangeError);
  });

  it('rastet auf 15 Minuten ein (Platzierung), 30 Min sind nur sichtbares Raster', () => {
    expect(GRID_STEP_MINUTES).toBe(15);
    expect(VISIBLE_GRID_MINUTES).toBe(30);
    expect(snapMinutes(7 * 60 + 7)).toBe(7 * 60);
    expect(snapMinutes(7 * 60 + 8)).toBe(7 * 60 + 15);
    expect(snapMinutes(7 * 60 + 22.4)).toBe(7 * 60 + 15);
    expect(snapMinutes(7 * 60 + 23)).toBe(7 * 60 + 30);
    expect(snapMinutes(44, 30)).toBe(30);
    expect(isOnGrid(15)).toBe(true);
    expect(isOnGrid(20)).toBe(false);
  });

  it('berechnet Dauer und Kürzel', () => {
    expect(durationMinutes('14:00', '14:15')).toBe(15);
    expect(durationMinutes('13:30', '15:00')).toBe(90);
    expect(formatDurationShort(15)).toBe('15 Min');
    expect(formatDurationShort(60)).toBe('1 Std');
    expect(formatDurationShort(90)).toBe('1 Std 30 Min');
    expect(formatTimeRange('14:00', '14:15')).toBe('14:00–14:15');
  });

  it('Tagesgrenzen sind konfigurierbar', () => {
    const b = makeDayBounds('07:00', '20:00');
    expect(b).toEqual(DEFAULT_DAY_BOUNDS);
    const late = makeDayBounds('08:30', '19:00');
    expect(isWithinDay({ start: 510, end: 540 }, late)).toBe(true);
    expect(isWithinDay({ start: 495, end: 540 }, late)).toBe(false);
    expect(() => makeDayBounds('10:00', '10:00')).toThrow();
  });

  it('Intervalle: Berühren ist keine Überlappung; Vereinigung zählt nichts doppelt', () => {
    expect(rangesOverlap({ start: 0, end: 60 }, { start: 60, end: 90 })).toBe(false);
    expect(rangesOverlap({ start: 0, end: 61 }, { start: 60, end: 90 })).toBe(true);
    expect(rangeContains({ start: 0, end: 60 }, { start: 0, end: 60 })).toBe(true);
    expect(rangeContains({ start: 0, end: 60 }, { start: 30, end: 75 })).toBe(false);
    expect(unionMinutes([{ start: 0, end: 60 }, { start: 30, end: 90 }, { start: 120, end: 135 }])).toBe(105);
    expect(unionMinutes([{ start: 0, end: 60 }], { start: 30, end: 300 })).toBe(30);
    expect(unionMinutes([])).toBe(0);
  });
});
