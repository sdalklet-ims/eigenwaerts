// Datumstexte fuer Klassenarbeiten (rein, UTC-sicher). Sachlich und ohne Druck:
// „in 9 Tagen“, „morgen“, „heute“, „war am Fr 11. Dez“ – nie „nur noch“, kein Countdown-Ton.

import type { IsoDate, TimeOfDay } from '../../../types';
import { daysBetween, parseIsoDate } from '../../../utils/dates';

const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'] as const;

/** „Fr 11. Dez“ – leer bei ungueltigem Datum. */
export function formatExamDate(date: IsoDate): string {
  const d = parseIsoDate(date);
  if (!d) return '';
  return `${WEEKDAYS_SHORT[d.getUTCDay()] ?? ''} ${d.getUTCDate()}. ${MONTHS_SHORT[d.getUTCMonth()] ?? ''}`;
}

/** Tage von heute bis zur Arbeit (negativ = vorbei); null bei ungueltigem Datum. */
export function daysUntilExam(date: IsoDate, today: IsoDate): number | null {
  return daysBetween(today, date);
}

/** „heute“, „morgen“, „in 9 Tagen“ bzw. „war am Fr 11. Dez“. */
export function examDayText(date: IsoDate, today: IsoDate): string {
  const days = daysUntilExam(date, today);
  if (days === null) return formatExamDate(date);
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  if (days > 1) return `in ${days} Tagen`;
  return `war am ${formatExamDate(date)}`;
}

/** „08:00 Uhr“ oder null (unbekannte Uhrzeit wird nie ersetzt). */
export function formatExamTime(time: TimeOfDay | null): string | null {
  return time ? `${time} Uhr` : null;
}

/**
 * Eine Zeile fuer Listen: „Fr 11. Dez · in 9 Tagen“ bzw. „Fr 11. Dez · 08:00 Uhr · morgen“.
 * Vergangene Arbeiten: „war am Fr 11. Dez“.
 */
export function examWhenLine(date: IsoDate, time: TimeOfDay | null, today: IsoDate): string {
  const days = daysUntilExam(date, today);
  if (days !== null && days < 0) return examDayText(date, today);
  const parts = [formatExamDate(date)];
  const t = formatExamTime(time);
  if (t) parts.push(t);
  parts.push(examDayText(date, today));
  return parts.filter((p) => p !== '').join(' · ');
}
