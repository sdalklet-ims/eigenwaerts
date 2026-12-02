// Wiederkehrende Termine: Vorkommen einer Woche berechnen und einzelne Vorkommen
// als konkrete Eintraege "herausloesen", ohne die Regel der Serie zu veraendern.

import {
  SCHEMA_VERSIONS,
  type CalendarEvent,
  type HortContainer,
  type Id,
  type IsoDate,
  type RecurringEvent,
  type Weekday,
} from '../../../types';
import { addDays, parseIsoDate } from '../../../utils/dates';
import type { Clock, IdFactory } from './clock';

/** Stabile ID eines (noch nicht gespeicherten) Vorkommens: "<serienId>@<datum>". */
export function occurrenceId(recurringEventId: Id, date: IsoDate): Id {
  return `${recurringEventId}@${date}`;
}

/** ISO-Wochentag (1 = Montag … 7 = Sonntag); null bei ungueltigem Datum. */
export function weekdayOf(date: IsoDate): Weekday | null {
  const d = parseIsoDate(date);
  if (!d) return null;
  return (d.getUTCDay() || 7) as Weekday;
}

/** Montag der Woche, in der date liegt; null bei ungueltigem Datum. */
export function mondayOf(date: IsoDate): IsoDate | null {
  const wd = weekdayOf(date);
  return wd === null ? null : addDays(date, 1 - wd);
}

/** Die sieben Daten einer Woche ab Montag. */
export function weekDates(weekMondayIso: IsoDate): IsoDate[] {
  const monday = mondayOf(weekMondayIso);
  if (!monday) return [];
  return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i) as IsoDate);
}

/** Gilt die Serie an diesem Datum (aktiv, Gueltigkeit, Wochentag, keine Ausnahme)? */
export function occursOn(series: RecurringEvent, date: IsoDate): boolean {
  if (!series.active) return false;
  const wd = weekdayOf(date);
  if (wd === null || !series.weekdays.includes(wd)) return false;
  if (date < series.validFrom) return false;
  if (series.validUntil !== null && date > series.validUntil) return false;
  return !series.exceptionDates.includes(date);
}

export interface ExpandOptions {
  /**
   * Bereits gespeicherte konkrete Eintraege. Gibt es fuer Serie+Datum schon einen
   * Eintrag mit recurringEventId, wird das Vorkommen zusaetzlich unterdrueckt
   * (Schutz gegen Doppelanzeige, falls die Ausnahme fehlt).
   */
  concreteEvents?: readonly Pick<CalendarEvent, 'recurringEventId' | 'date'>[];
}

/**
 * Alle Vorkommen der Woche als CalendarEvent (id = occurrenceId, recurringEventId gesetzt).
 * weekMondayIso darf auch ein anderer Tag der Woche sein; es wird auf Montag normalisiert.
 * Sortiert nach Datum und Startzeit. Keine Seiteneffekte: Zeitstempel stammen von der Serie.
 */
export function expandRecurring(
  recurringEvents: readonly RecurringEvent[],
  weekMondayIso: IsoDate,
  options: ExpandOptions = {},
): CalendarEvent[] {
  const taken = new Set(
    (options.concreteEvents ?? [])
      .filter((e) => e.recurringEventId !== null)
      .map((e) => occurrenceId(e.recurringEventId as Id, e.date)),
  );
  const result: CalendarEvent[] = [];
  for (const date of weekDates(weekMondayIso)) {
    for (const series of recurringEvents) {
      if (!occursOn(series, date)) continue;
      const id = occurrenceId(series.id, date);
      if (taken.has(id)) continue;
      result.push({
        id,
        schemaVersion: SCHEMA_VERSIONS.calendarEvent,
        createdAt: series.createdAt,
        updatedAt: series.updatedAt,
        title: series.title,
        kind: series.kind,
        collisionClass: series.collisionClass,
        date,
        startTime: series.startTime,
        endTime: series.endTime,
        recurringEventId: series.id,
        packageRef: null,
        hortContainerId: null,
        notes: null,
      });
    }
  }
  return result.sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
}

/** Ein Vorkommen vom Typ 'hort' als HortContainer (z.B. fuer die Hort-Logik). */
export function occurrenceToHort(occurrence: CalendarEvent): HortContainer {
  return {
    id: occurrence.id,
    schemaVersion: SCHEMA_VERSIONS.hortContainer,
    createdAt: occurrence.createdAt,
    updatedAt: occurrence.updatedAt,
    title: occurrence.title,
    date: occurrence.date,
    startTime: occurrence.startTime,
    endTime: occurrence.endTime,
    recurringEventId: occurrence.recurringEventId,
    notes: occurrence.notes,
  };
}

export type MaterializeResult =
  | {
      ok: true;
      /** Kopie der Serie, nur um die Datumsausnahme ergaenzt (Regel unveraendert). */
      series: RecurringEvent;
      /** Konkreter Eintrag, der das Vorkommen an diesem Tag ersetzt. */
      event: CalendarEvent;
    }
  | { ok: false; reason: 'not_an_occurrence' };

export interface MaterializeOptions {
  clock: Clock;
  makeId: IdFactory;
  /** Abweichende Angaben fuer genau dieses Vorkommen (z.B. andere Uhrzeit). */
  changes?: Partial<Pick<CalendarEvent, 'title' | 'startTime' | 'endTime' | 'notes' | 'date'>>;
}

/**
 * Loest ein einzelnes Vorkommen aus der Serie heraus ("nur dieser Termin").
 * Die Serie selbst (Wochentage, Zeiten, Gueltigkeit) bleibt unveraendert; sie erhaelt
 * lediglich das Datum als Ausnahme. Das Eingabeobjekt wird nicht veraendert.
 */
export function materializeOccurrence(
  series: RecurringEvent,
  date: IsoDate,
  options: MaterializeOptions,
): MaterializeResult {
  if (!occursOn(series, date)) return { ok: false, reason: 'not_an_occurrence' };
  const now = options.clock();
  const changes = options.changes ?? {};
  const event: CalendarEvent = {
    id: options.makeId('termin'),
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: now,
    updatedAt: now,
    title: changes.title ?? series.title,
    kind: series.kind,
    collisionClass: series.collisionClass,
    date: changes.date ?? date,
    startTime: changes.startTime ?? series.startTime,
    endTime: changes.endTime ?? series.endTime,
    recurringEventId: series.id,
    packageRef: null,
    hortContainerId: null,
    notes: changes.notes ?? null,
  };
  const updatedSeries: RecurringEvent = {
    ...series,
    weekdays: [...series.weekdays],
    exceptionDates: [...series.exceptionDates, date].sort(),
    updatedAt: now,
  };
  return { ok: true, series: updatedSeries, event };
}
