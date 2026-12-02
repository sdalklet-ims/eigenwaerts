// Datums- und Zeit-Hilfen für die Kalenderdarstellung (UTC, ohne Zeitzonenfallen).

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'] as const;
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr'] as const;

export function parseDateIso(iso: string): Date | null {
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function addDaysIso(iso: string, days: number): string | null {
  const date = parseDateIso(iso);
  if (!date) return null;
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** "30. Nov" – leer bei ungültigem Datum. */
export function formatDayMonth(iso: string): string {
  const date = parseDateIso(iso);
  if (!date) return '';
  return `${date.getUTCDate()}. ${MONTHS[date.getUTCMonth()] ?? ''}`;
}

/** ISO-8601-Kalenderwoche eines Datums (Montag der Woche genügt). */
export function isoWeekNumber(iso: string): number | null {
  const date = parseDateIso(iso);
  if (!date) return null;
  const weekday = date.getUTCDay() || 7;
  const thursday = new Date(date.getTime() + (4 - weekday) * DAY_MS);
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1;
}

/** Minuten ab Mitternacht als "HH:MM". */
export function formatMinute(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
