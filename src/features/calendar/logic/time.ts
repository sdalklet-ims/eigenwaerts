// Uhrzeiten, Raster und Tagesgrenzen. Rein rechnerisch, keine Seiteneffekte.
//
// Intern wird mit "Minuten seit Mitternacht" gerechnet (0 … 1440).
// Platzierung und Groesse von Bloecken: 15-Minuten-Schritte (GRID_STEP_MINUTES).
// Das sichtbare 30-Minuten-Raster (VISIBLE_GRID_MINUTES) ist reine Darstellung.

import type { TimeOfDay } from '../../../types';

/** Schrittweite fuer Platzierung und Groessenaenderung. */
export const GRID_STEP_MINUTES = 15;
/** Sichtbare Rasterlinien im Kalender (nur Darstellung, keine Logik). */
export const VISIBLE_GRID_MINUTES = 30;
/** Kein Block darf kuerzer sein. */
export const MIN_BLOCK_MINUTES = 15;
export const MINUTES_PER_DAY = 1440;

const TIME_RE = /^(?:([01]\d|2[0-3]):([0-5]\d)|(24):(00))$/;

/** Halboffenes Zeitintervall [start, end) in Minuten seit Mitternacht. */
export interface MinuteRange {
  start: number;
  end: number;
}

/** Tagesgrenzen: frueheste und spaeteste planbare Minute. */
export interface DayBounds {
  startMinutes: number;
  endMinutes: number;
}

/** "HH:MM" -> Minuten; null bei ungueltiger Uhrzeit. "24:00" ist als Tagesende erlaubt. */
export function parseTimeOfDay(value: string): number | null {
  const m = TIME_RE.exec(value);
  if (!m) return null;
  const h = Number(m[1] ?? m[3]);
  const min = Number(m[2] ?? m[4]);
  return h * 60 + min;
}

/** Wie parseTimeOfDay, wirft aber bei ungueltiger Eingabe (Programmierfehler). */
export function timeToMinutes(value: TimeOfDay): number {
  const m = parseTimeOfDay(value);
  if (m === null) throw new RangeError(`Ungueltige Uhrzeit: "${value}"`);
  return m;
}

/** Minuten -> "HH:MM". Erlaubt 0 … 1440 (ganzzahlig). */
export function minutesToTime(minutes: number): TimeOfDay {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MINUTES_PER_DAY) {
    throw new RangeError(`Ungueltige Minutenzahl: ${minutes}`);
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Rundet auf das naechste Vielfache von step (Standard 15). Halbe Schritte runden auf. */
export function snapMinutes(minutes: number, step: number = GRID_STEP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

export function isOnGrid(minutes: number, step: number = GRID_STEP_MINUTES): boolean {
  return Number.isInteger(minutes) && minutes % step === 0;
}

/** Dauer zwischen zwei Uhrzeiten in Minuten (end - start). */
export function durationMinutes(startTime: TimeOfDay, endTime: TimeOfDay): number {
  return timeToMinutes(endTime) - timeToMinutes(startTime);
}

/** Kurzform einer Dauer fuer Bloecke, z.B. "15 Min", "1 Std", "1 Std 30 Min". */
export function formatDurationShort(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min`;
  if (m === 0) return `${h} Std`;
  return `${h} Std ${m} Min`;
}

/** Zeitspanne als "07:00–08:30". */
export function formatTimeRange(startTime: TimeOfDay, endTime: TimeOfDay): string {
  return `${startTime}–${endTime}`;
}

/** Tagesgrenzen aus Uhrzeiten, z.B. makeDayBounds('07:00', '20:00'). */
export function makeDayBounds(start: TimeOfDay, end: TimeOfDay): DayBounds {
  const startMinutes = timeToMinutes(start);
  const endMinutes = timeToMinutes(end);
  if (endMinutes - startMinutes < MIN_BLOCK_MINUTES) {
    throw new RangeError(`Tagesgrenzen zu eng: ${start}–${end}`);
  }
  return { startMinutes, endMinutes };
}

/** Standard-Tagesgrenzen 07:00–20:00 (einstellbar). */
export const DEFAULT_DAY_BOUNDS: DayBounds = Object.freeze({ startMinutes: 7 * 60, endMinutes: 20 * 60 });

export function rangeOf(item: { startTime: TimeOfDay; endTime: TimeOfDay }): MinuteRange {
  return { start: timeToMinutes(item.startTime), end: timeToMinutes(item.endTime) };
}

/** Echte Ueberlappung; Beruehren (08:00–09:00 und 09:00–10:00) zaehlt nicht. */
export function rangesOverlap(a: MinuteRange, b: MinuteRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/** inner liegt vollstaendig in outer. */
export function rangeContains(outer: MinuteRange, inner: MinuteRange): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

export function isWithinDay(range: MinuteRange, bounds: DayBounds): boolean {
  return range.start >= bounds.startMinutes && range.end <= bounds.endMinutes;
}

/** Laenge der Vereinigung mehrerer Intervalle (optional auf clip beschnitten) – nichts doppelt gezaehlt. */
export function unionMinutes(ranges: readonly MinuteRange[], clip?: MinuteRange): number {
  const pieces = ranges
    .map((r) => (clip ? { start: Math.max(r.start, clip.start), end: Math.min(r.end, clip.end) } : r))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart = -1;
  let curEnd = -1;
  for (const r of pieces) {
    if (r.start > curEnd) {
      if (curEnd > curStart) total += curEnd - curStart;
      curStart = r.start;
      curEnd = r.end;
    } else if (r.end > curEnd) {
      curEnd = r.end;
    }
  }
  if (curEnd > curStart) total += curEnd - curStart;
  return total;
}

/** Laenge des Schnitts von a mit der Vereinigung von others. */
export function overlapMinutes(a: MinuteRange, others: readonly MinuteRange[]): number {
  return unionMinutes(others, a);
}
