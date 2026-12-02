// Datums-Hilfen ohne Zeitzonen-Fallen: Kalenderdaten werden immer als UTC-Mitternacht gerechnet.

import type { IsoDate, WeekId } from '../types';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEK_ID = /^(\d{4})-KW(\d{2})$/;
const DAY_MS = 86_400_000;

/** Wandelt JJJJ-MM-TT in einen UTC-Zeitpunkt; null bei ungueltigem Datum (z.B. 2026-02-30). */
export function parseIsoDate(value: string): Date | null {
  const m = ISO_DATE.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function formatIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** Tage von a bis b (b - a); null bei ungueltigem Datum. */
export function daysBetween(a: IsoDate, b: IsoDate): number | null {
  const da = parseIsoDate(a);
  const db = parseIsoDate(b);
  if (!da || !db) return null;
  return Math.round((db.getTime() - da.getTime()) / DAY_MS);
}

export function addDays(date: IsoDate, days: number): IsoDate | null {
  const d = parseIsoDate(date);
  return d ? formatIsoDate(new Date(d.getTime() + days * DAY_MS)) : null;
}

/** ISO-8601-Kalenderwoche eines Datums als WeekId, z.B. "2026-KW49". */
export function isoWeekIdOf(date: IsoDate): WeekId | null {
  const d = parseIsoDate(date);
  if (!d) return null;
  const weekday = d.getUTCDay() || 7; // 1 = Montag … 7 = Sonntag
  // Donnerstag derselben Woche bestimmt das Wochenjahr.
  const thursday = new Date(d.getTime() + (4 - weekday) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1;
  return `${year}-KW${String(week).padStart(2, '0')}`;
}

/** Montag der Woche einer WeekId; null bei ungueltiger WeekId. */
export function mondayOfWeek(weekId: WeekId): IsoDate | null {
  const m = WEEK_ID.exec(weekId);
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Weekday = jan4.getUTCDay() || 7;
  const monday = new Date(jan4.getTime() + ((week - 1) * 7 - (jan4Weekday - 1)) * DAY_MS);
  const result = formatIsoDate(monday);
  return isoWeekIdOf(result) === weekId ? result : null;
}
