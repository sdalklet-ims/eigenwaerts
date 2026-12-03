// Texte fuer „Heute“, offene Aufgaben und Fortschritt (Produktkonzept §15, §16).
// Kurz, freundlich, sachlich. Keine Druck-, Dringlichkeits- oder Vorwurfswoerter,
// kein Rot/Warnen, kein Lob-Uebermass. Die UI zeigt diese Konstanten unveraendert.

import type { IsoDate } from '../../../types';
import { parseIsoDate } from '../../../utils/dates';
import { formatExamDate } from '../../exams/logic/dates';

/** Frage zu jeder offenen Aufgabe (§16). */
export const OPEN_ITEM_QUESTION = 'Diese Aufgabe ist noch offen. Wann möchtest du sie machen?';

export const OPEN_ITEMS_TEXTS = {
  title: 'Noch offene Aufgaben',
  required: 'Pflichtaufgaben',
  optional: 'Freiwillig',
  /** Dezent, ohne Nachdruck. */
  optionalHint: 'Freiwillige Aufgaben kannst du machen, wenn du magst.',
  learning: 'Für Klassenarbeiten',
  notScheduled: 'Noch nicht eingeplant',
  /** „War eingeplant: Di 1. Dez, 15:00“ */
  wasPlanned: (dateText: string, time: string) => `War eingeplant: ${dateText}, ${time} Uhr`,
} as const;

/** Die drei Wege fuer eine offene Aufgabe (nie automatisch, das Kind waehlt). */
export const OPEN_ITEM_OPTIONS = {
  neueZeit: { id: 'neue-zeit', label: 'Neue Zeit wählen' },
  andererTag: { id: 'anderer-tag', label: 'Auf einen anderen Tag legen' },
  zurueck: { id: 'zurueck', label: 'Erst mal zurück zu „Noch einzuplanen“' },
} as const;

export const DAY_VIEW_TEXTS = {
  emptyWeekday: 'Für diesen Tag ist noch nichts eingeplant.',
  emptyWeekend: 'Wochenende! Für heute ist nichts eingeplant.',
  emptyWeekendOtherDay: 'Wochenende. Für diesen Tag ist nichts eingeplant.',
  doneLabel: 'Geschafft',
  inHort: 'Im Hort',
  atHome: 'Zu Hause',
  examTimeUnknown: 'Uhrzeit noch unbekannt',
} as const;

/** Dezenter Hinweis zu allen Paket-Zahlen: Pakete sind verschieden gross. */
export const PACKAGE_SIZE_NOTE = 'Pakete sind unterschiedlich groß. Die Zahlen zeigen nur, wie viele es sind.';

/** Hinweis neben „Geplant / Gearbeitet“: keine Wertung. */
export const PLAN_ACTUAL_NOTE = 'Oft dauert etwas anders als geplant. Das ist ganz normal.';

/** Abgabedatum sachlich: „Abgabe war am Fr 4. Dez“, „Abgabe ist heute“, „Abgabe am Fr 11. Dez“. */
export function deadlineNote(dueDate: IsoDate | null, today: IsoDate): string | null {
  if (!dueDate || !parseIsoDate(dueDate)) return null;
  if (dueDate < today) return `Abgabe war am ${formatExamDate(dueDate)}`;
  if (dueDate === today) return 'Abgabe ist heute';
  return `Abgabe am ${formatExamDate(dueDate)}`;
}

const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'] as const;
const MONTHS_LONG = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

/** „Mittwoch, 2. Dezember“ – leer bei ungueltigem Datum. */
export function formatDayTitle(date: IsoDate): string {
  const d = parseIsoDate(date);
  if (!d) return '';
  return `${WEEKDAYS_LONG[d.getUTCDay()] ?? ''}, ${d.getUTCDate()}. ${MONTHS_LONG[d.getUTCMonth()] ?? ''}`;
}

/** Samstag oder Sonntag? */
export function isWeekendDate(date: IsoDate): boolean {
  const d = parseIsoDate(date);
  return d !== null && (d.getUTCDay() === 0 || d.getUTCDay() === 6);
}
