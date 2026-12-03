// „Noch offene Aufgaben“ (Produktkonzept §16), rein.
//
// Offen ist ein Paket (Hausaufgabe oder Lernpaket), das nicht 'geschafft' ist und
//  a) eingeplant war und dessen Zeit vorbei ist (Tag vor heute oder Ende <= jetzt), oder
//  b) noch gar nicht eingeplant ist UND
//     - Hausaufgabe: die Abgabe ist bekannt und heute/morgen/vorbei, oder die Schulwoche
//       der Aufgabe ist vorbei (ab Samstag dieser Woche),
//     - Lernpaket: die Klassenarbeit ist heute oder morgen.
// Lernpakete fuer bereits vergangene Arbeiten und Pakete gestrichener Aufgaben/Arbeiten
// tauchen hier nicht auf (sie bleiben unveraendert gespeichert).
//
// Diese Funktion liest nur. Sie verschiebt, plant, loescht oder bestraft nie etwas: jede
// Option ist nur ein Angebot; das Kind entscheidet (Dienste: rescheduleItem/moveBackToTray).

import type { CalendarEvent, Id, IsoDate, TimeOfDay } from '../../../types';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { formatExamDate } from '../../exams/logic/dates';
import { allItemInfos, isOver, type DayMoment, type ItemInfo, type ItemSources } from './items';
import { OPEN_ITEM_OPTIONS, OPEN_ITEM_QUESTION, OPEN_ITEMS_TEXTS, deadlineNote } from './texts';

export type OpenReason = 'zeit-vorbei' | 'nicht-eingeplant';

export type OpenOptionId = (typeof OPEN_ITEM_OPTIONS)[keyof typeof OPEN_ITEM_OPTIONS]['id'];

export interface OpenOption {
  id: OpenOptionId;
  label: string;
  /** reschedule → rescheduleItem(db, ref, {date, startTime}); unschedule → moveBackToTray(db, ref). */
  action: 'reschedule' | 'unschedule';
  /** Vorschlag fuer die Datumsauswahl: true = gleicher Tag (heute), false = anderen Tag waehlen. */
  sameDay: boolean;
}

export interface OpenItem extends ItemInfo {
  reason: OpenReason;
  /** Wo es eingeplant war (nur bei 'zeit-vorbei'). */
  plannedDate: IsoDate | null;
  plannedStart: TimeOfDay | null;
  plannedEnd: TimeOfDay | null;
  /** „War eingeplant: Di 1. Dez, 15:00 Uhr“ bzw. „Noch nicht eingeplant“. */
  plannedText: string;
  /** Sachlich, nur bei bekanntem Abgabedatum: „Abgabe war am Fr 4. Dez“. */
  deadlineNote: string | null;
  /** Abgabedatum liegt vor heute (sachliche Information, kein Vorwurf). */
  deadlinePassed: boolean;
  question: string;
  options: OpenOption[];
}

export interface OpenItemsResult {
  /** Pflicht-Hausaufgaben. */
  required: OpenItem[];
  /** Freiwillige Hausaufgaben – getrennt, ohne Nachdruck. */
  optional: OpenItem[];
  /** Lernpakete fuer kommende Klassenarbeiten. */
  learning: OpenItem[];
  total: number;
  question: string;
}

const RESCHEDULE_OPTIONS: OpenOption[] = [
  { ...OPEN_ITEM_OPTIONS.neueZeit, action: 'reschedule', sameDay: true },
  { ...OPEN_ITEM_OPTIONS.andererTag, action: 'reschedule', sameDay: false },
];
const BACK_OPTION: OpenOption = { ...OPEN_ITEM_OPTIONS.zurueck, action: 'unschedule', sameDay: false };

/** Optionen je Eintrag: „zurück“ nur, wenn das Paket gerade im Kalender liegt. */
export function openOptionsFor(reason: OpenReason): OpenOption[] {
  return reason === 'zeit-vorbei' ? [...RESCHEDULE_OPTIONS, BACK_OPTION] : [...RESCHEDULE_OPTIONS];
}

/** Ab Samstag der Woche einer Aufgabe ist deren Schulwoche vorbei. */
function weekIsOver(weekId: string, today: IsoDate): boolean {
  const monday = mondayOfWeek(weekId);
  const saturday = monday ? addDays(monday, 5) : null;
  return saturday !== null && today >= saturday;
}

function compareOpen(a: OpenItem, b: OpenItem): number {
  const when = (i: OpenItem) => i.plannedDate ?? i.dueDate ?? i.examDate ?? '9999-12-31';
  return when(a).localeCompare(when(b)) || (a.plannedStart ?? '').localeCompare(b.plannedStart ?? '') || a.title.localeCompare(b.title, 'de') || a.ref.id.localeCompare(b.ref.id);
}

export function collectOpenItems(src: ItemSources & { events: readonly CalendarEvent[] }, now: DayMoment): OpenItemsResult {
  const events = new Map<Id, CalendarEvent>(src.events.map((e) => [e.id, e]));
  const tomorrow = addDays(now.date, 1) ?? now.date;
  const weekOf = new Map(src.assignments.map((a) => [a.id, a.weekId]));
  const result: OpenItemsResult = { required: [], optional: [], learning: [], total: 0, question: OPEN_ITEM_QUESTION };

  for (const info of allItemInfos(src)) {
    if (info.status === 'geschafft' || info.withdrawn) continue;
    if (info.category === 'lernpaket' && info.examDate !== null && info.examDate < now.date) continue;
    const event = info.calendarEventId ? events.get(info.calendarEventId) : undefined;
    const linked = event && event.packageRef?.id === info.ref.id && event.packageRef.type === info.ref.type ? event : undefined;
    let reason: OpenReason | null = null;
    if (linked) {
      if (isOver(linked.date, linked.endTime, now)) reason = 'zeit-vorbei';
    } else if (info.category === 'hausaufgabe') {
      const dueSoon = info.dueDate !== null && info.dueDate <= tomorrow;
      const weekId = info.assignmentId ? weekOf.get(info.assignmentId) : undefined;
      if (dueSoon || (weekId !== undefined && weekIsOver(weekId, now.date))) reason = 'nicht-eingeplant';
    } else if (info.examDate !== null && info.examDate <= tomorrow) {
      reason = 'nicht-eingeplant';
    }
    if (!reason) continue;

    const item: OpenItem = {
      ...info,
      reason,
      plannedDate: reason === 'zeit-vorbei' ? (linked?.date ?? null) : null,
      plannedStart: reason === 'zeit-vorbei' ? (linked?.startTime ?? null) : null,
      plannedEnd: reason === 'zeit-vorbei' ? (linked?.endTime ?? null) : null,
      plannedText:
        reason === 'zeit-vorbei' && linked
          ? OPEN_ITEMS_TEXTS.wasPlanned(formatExamDate(linked.date), linked.startTime)
          : OPEN_ITEMS_TEXTS.notScheduled,
      deadlineNote: deadlineNote(info.dueDate, now.date),
      deadlinePassed: info.dueDate !== null && info.dueDate < now.date,
      question: OPEN_ITEM_QUESTION,
      options: openOptionsFor(reason),
    };
    if (info.category === 'lernpaket') result.learning.push(item);
    else if (info.required) result.required.push(item);
    else result.optional.push(item);
  }
  result.required.sort(compareOpen);
  result.optional.sort(compareOpen);
  result.learning.sort(compareOpen);
  result.total = result.required.length + result.optional.length + result.learning.length;
  return result;
}
