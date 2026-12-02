// Hilfen fuer Ziehen und Groessenaendern. Reine Umrechnungen; Ergebnisse sind neue Objekte.

import type { IsoDate, IsoDateTime, TimeOfDay } from '../../../types';
import type { Clock } from './clock';
import {
  GRID_STEP_MINUTES,
  MIN_BLOCK_MINUTES,
  minutesToTime,
  rangeOf,
  snapMinutes,
  type DayBounds,
  type MinuteRange,
} from './time';

/** Pixel (ab Oberkante des Tages) -> Minuten seit Mitternacht, ungerundet. */
export function pixelToMinutes(px: number, pxPerHour: number, dayStartMinutes: number): number {
  return dayStartMinutes + (px * 60) / pxPerHour;
}

/** Minuten seit Mitternacht -> Pixel ab Oberkante des Tages. */
export function minutesToPixel(minutes: number, pxPerHour: number, dayStartMinutes: number): number {
  return ((minutes - dayStartMinutes) * pxPerHour) / 60;
}

/** Pixel -> auf 15 Minuten gerundete Minuten. */
export function pixelToSnappedMinutes(px: number, pxPerHour: number, dayStartMinutes: number): number {
  return snapMinutes(pixelToMinutes(px, pxPerHour, dayStartMinutes));
}

/**
 * Schiebt ein Intervall in die Tagesgrenzen, die Dauer bleibt erhalten.
 * Ist es laenger als der Tag, wird es auf den Tag beschnitten.
 */
export function clampToDay(range: MinuteRange, bounds: DayBounds): MinuteRange {
  const duration = range.end - range.start;
  const dayLength = bounds.endMinutes - bounds.startMinutes;
  if (duration >= dayLength) return { start: bounds.startMinutes, end: bounds.endMinutes };
  if (range.start < bounds.startMinutes) return { start: bounds.startMinutes, end: bounds.startMinutes + duration };
  if (range.end > bounds.endMinutes) return { start: bounds.endMinutes - duration, end: bounds.endMinutes };
  return { ...range };
}

/** Minimaler Zuschnitt, den moveEvent/resizeEvent brauchen (CalendarEvent und HortContainer passen). */
export interface TimedEntry {
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  updatedAt: IsoDateTime;
}

function withTimes<T extends TimedEntry>(entry: T, date: IsoDate, range: MinuteRange, clock: Clock): T {
  return {
    ...entry,
    date,
    startTime: minutesToTime(range.start),
    endTime: minutesToTime(range.end),
    updatedAt: clock(),
  };
}

/**
 * Verschiebt um deltaMinutes (beliebig, wird auf 15 Min gerastert) an targetDate.
 * Die Dauer bleibt erhalten (gerastert, mindestens 15 Min). Mit bounds wird in den Tag geschoben.
 * Ob die neue Lage erlaubt ist, prueft canPlace.
 */
export function moveEvent<T extends TimedEntry>(
  event: T,
  deltaMinutes: number,
  targetDate: IsoDate,
  clock: Clock,
  bounds?: DayBounds,
): T {
  const r = rangeOf(event);
  const duration = Math.max(MIN_BLOCK_MINUTES, snapMinutes(r.end - r.start));
  const start = snapMinutes(r.start + deltaMinutes);
  let next: MinuteRange = { start, end: start + duration };
  next = bounds ? clampToDay(next, bounds) : clampToDay(next, { startMinutes: 0, endMinutes: 1440 });
  return withTimes(event, targetDate, next, clock);
}

/**
 * Aendert Beginn oder Ende auf newMinutes (gerastert). Die Gegenkante bleibt fest;
 * die Dauer wird nie kleiner als 15 Minuten. Mit bounds bleibt die Kante im Tag.
 */
export function resizeEvent<T extends TimedEntry>(
  event: T,
  edge: 'start' | 'end',
  newMinutes: number,
  clock: Clock,
  bounds?: DayBounds,
): T {
  const r = rangeOf(event);
  const lo = bounds?.startMinutes ?? 0;
  const hi = bounds?.endMinutes ?? 1440;
  const snapped = snapMinutes(newMinutes, GRID_STEP_MINUTES);
  let next: MinuteRange;
  if (edge === 'end') {
    const end = Math.min(hi, Math.max(snapped, r.start + MIN_BLOCK_MINUTES));
    next = { start: Math.min(r.start, end - MIN_BLOCK_MINUTES), end };
  } else {
    const start = Math.max(lo, Math.min(snapped, r.end - MIN_BLOCK_MINUTES));
    next = { start, end: Math.max(r.end, start + MIN_BLOCK_MINUTES) };
  }
  return withTimes(event, event.date, next, clock);
}
