// Tagesansicht „Heute“ (Produktkonzept §15), rein. Stellt fuer EINEN Tag zusammen, nach
// Zeit sortiert: Schule und feste Termine (Serien expandiert), Hort-Rahmen mit den darin
// liegenden Eintraegen, geplante Hausaufgaben- und Lernpakete (Status vom Paket, eine
// Quelle der Wahrheit), Freizeit, Zeitmarken von Klassenarbeiten mit bekannter Uhrzeit.
// Klassenarbeiten ohne Uhrzeit stehen als Tageshinweis daneben (keine erfundene Uhrzeit,
// keine Dauer). Erledigte Pakete bleiben sichtbar. Ein leerer Tag (z. B. Wochenende) ist
// gueltig und bekommt einen freundlichen Satz.

import type { CalendarEvent, CollisionClass, EventKind, Exam, HortContainer, Id, IsoDate, TimeOfDay } from '../../../types';
import type { WeekView } from '../../calendar/state/weekData';
import { buildExamCalendarItems, type ExamCalendarItem } from '../../exams/logic/calendar';
import { mondayOf } from '../../calendar/logic';
import { createItemResolver, eventMinutes, isOver, type DayMoment, type ItemInfo, type ItemSources } from './items';
import { plannedLocationOf, type PlannedLocation } from './location';
import { DAY_VIEW_TEXTS, formatDayTitle, isWeekendDate } from './texts';

/** Grobe Einordnung fester/freier Eintraege fuer Symbol und Beschriftung. */
export type DayEntryCategory = 'schule' | 'termin' | 'freizeit' | 'lernzeit';

export interface DayEntryItem {
  type: 'eintrag';
  id: Id;
  title: string;
  kind: EventKind;
  collisionClass: CollisionClass;
  category: DayEntryCategory;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Aus einer Serie (wiederkehrend). */
  fromSeries: boolean;
  /** Hort, in dem der Eintrag vollstaendig liegt. */
  hortId: Id | null;
  isPast: boolean;
  event: CalendarEvent;
}

export interface DayPackageItem extends ItemInfo {
  type: 'paket';
  /** Kalendereintrag des Pakets an diesem Tag. */
  eventId: Id;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Geplante Dauer (Laenge des Eintrags). */
  plannedMinutes: number;
  hortId: Id | null;
  plannedLocation: PlannedLocation;
  /** status === 'geschafft' (bleibt sichtbar). */
  done: boolean;
  /** Zeitraum vorbei (bezogen auf now). */
  isPast: boolean;
}

export interface DayHortItem {
  type: 'hort';
  id: Id;
  title: string;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  fromSeries: boolean;
  isPast: boolean;
  hort: HortContainer;
  /** Pakete und freie Eintraege, die vollstaendig im Hort liegen, nach Zeit sortiert. */
  children: Array<DayPackageItem | DayEntryItem>;
}

/** Klassenarbeit mit bekannter Uhrzeit: nur der Beginn, keine Dauer. */
export interface DayExamMarkItem {
  type: 'zeitmarke';
  examId: Id;
  title: string;
  subject: string;
  /** Wirksame Uhrzeit (Plan vor eigener Angabe). */
  time: TimeOfDay;
  label: string;
  exam: ExamCalendarItem;
}

export type DayTimelineItem = DayEntryItem | DayPackageItem | DayHortItem | DayExamMarkItem;

export interface DayView {
  date: IsoDate;
  /** „Mittwoch, 2. Dezember“ */
  title: string;
  isToday: boolean;
  isWeekend: boolean;
  /** Oberste Ebene, nach Zeit sortiert (Hort-Kinder stecken in DayHortItem.children). */
  timeline: DayTimelineItem[];
  /** Klassenarbeiten ohne Uhrzeit: Tageshinweis. */
  examHints: ExamCalendarItem[];
  /** Alle Pakete des Tages (auch die im Hort), nach Zeit. */
  packages: DayPackageItem[];
  /** Nichts eingeplant und keine Arbeit – gueltig, kein Fehler. */
  isEmpty: boolean;
  /** Freundlicher Satz fuer einen leeren Tag, sonst null. */
  emptyText: string | null;
}

export interface DayViewInput {
  date: IsoDate;
  now: DayMoment;
  /** Woche, in der date liegt (buildWeekView(loadWeekData(...))). */
  week: Pick<WeekView, 'events' | 'horts' | 'entries' | 'hortInfo'>;
  /** Klassenarbeiten (mindestens die des Tages; andere werden ignoriert). */
  exams: readonly Exam[];
  sources: ItemSources;
}

function categoryOf(e: Pick<CalendarEvent, 'kind' | 'collisionClass'>): DayEntryCategory {
  if (e.kind === 'schule') return 'schule';
  if (e.kind === 'aufgabe' || e.kind === 'lernen' || e.collisionClass === 'aufgabe') return 'lernzeit';
  if (e.collisionClass === 'flexibel') return 'freizeit';
  return 'termin';
}

const TYPE_ORDER: Record<DayTimelineItem['type'], number> = { zeitmarke: 0, eintrag: 1, hort: 2, paket: 3 };

function startOf(item: DayTimelineItem): TimeOfDay {
  return item.type === 'zeitmarke' ? item.time : item.startTime;
}

function idOf(item: DayTimelineItem): string {
  return item.type === 'zeitmarke' ? item.examId : item.type === 'paket' ? item.eventId : item.id;
}

export function compareTimeline(a: DayTimelineItem, b: DayTimelineItem): number {
  return startOf(a).localeCompare(startOf(b)) || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || idOf(a).localeCompare(idOf(b));
}

export function buildDayView(input: DayViewInput): DayView {
  const { date, now, week } = input;
  const resolve = createItemResolver(input.sources);
  const dayHorts = week.horts.filter((h) => h.date === date);
  const nested = new Map<Id, Array<DayPackageItem | DayEntryItem>>();
  const top: DayTimelineItem[] = [];
  const packages: DayPackageItem[] = [];

  for (const event of week.events) {
    if (event.date !== date) continue;
    const info = week.hortInfo[event.id];
    const hortId = info?.placement === 'inside' ? info.hortId : null;
    const pkgInfo = event.packageRef ? resolve(event.packageRef) : null;
    let item: DayPackageItem | DayEntryItem;
    if (pkgInfo) {
      item = {
        ...pkgInfo,
        type: 'paket',
        eventId: event.id,
        startTime: event.startTime,
        endTime: event.endTime,
        plannedMinutes: eventMinutes(event),
        hortId,
        plannedLocation: plannedLocationOf(event, dayHorts),
        done: pkgInfo.status === 'geschafft',
        isPast: isOver(date, event.endTime, now),
      };
      packages.push(item);
    } else {
      // Auch ein Eintrag, dessen Paket fehlt, bleibt sichtbar (nichts geht verloren).
      item = {
        type: 'eintrag',
        id: event.id,
        title: event.title,
        kind: event.kind,
        collisionClass: event.collisionClass,
        category: categoryOf(event),
        startTime: event.startTime,
        endTime: event.endTime,
        fromSeries: event.recurringEventId !== null,
        hortId,
        isPast: isOver(date, event.endTime, now),
        event,
      };
    }
    if (hortId && dayHorts.some((h) => h.id === hortId)) nested.set(hortId, [...(nested.get(hortId) ?? []), item]);
    else top.push(item);
  }

  for (const h of dayHorts) {
    const children = (nested.get(h.id) ?? []).sort(compareTimeline) as Array<DayPackageItem | DayEntryItem>;
    top.push({
      type: 'hort',
      id: h.id,
      title: h.title,
      startTime: h.startTime,
      endTime: h.endTime,
      fromSeries: h.recurringEventId !== null,
      isPast: isOver(date, h.endTime, now),
      hort: h,
      children,
    });
  }

  const monday = mondayOf(date) ?? date;
  const examItems = buildExamCalendarItems(
    input.exams.filter((e) => e.date === date),
    monday,
  );
  const examHints: ExamCalendarItem[] = [];
  for (const ex of examItems) {
    if (ex.kind === 'zeitmarke' && ex.time) {
      top.push({ type: 'zeitmarke', examId: ex.examId, title: ex.title, subject: ex.subject, time: ex.time, label: ex.label, exam: ex });
    } else examHints.push(ex);
  }

  top.sort(compareTimeline);
  packages.sort(compareTimeline);
  const isWeekend = isWeekendDate(date);
  const isToday = date === now.date;
  const isEmpty = top.length === 0 && examHints.length === 0;
  const emptyText = !isEmpty
    ? null
    : isWeekend
      ? isToday
        ? DAY_VIEW_TEXTS.emptyWeekend
        : DAY_VIEW_TEXTS.emptyWeekendOtherDay
      : DAY_VIEW_TEXTS.emptyWeekday;
  return { date, title: formatDayTitle(date), isToday, isWeekend, timeline: top, examHints, packages, isEmpty, emptyText };
}

/** Ende des letzten Pakets des Tages (Hausaufgabe oder Lernpaket); null ohne Pakete. */
export function lastPackageEnd(view: Pick<DayView, 'packages'>): TimeOfDay | null {
  return view.packages.reduce<TimeOfDay | null>((max, p) => (max === null || p.endTime > max ? p.endTime : max), null);
}
