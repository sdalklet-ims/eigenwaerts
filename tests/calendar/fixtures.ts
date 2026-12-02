// Fantasiedaten fuer Kalendertests. Keine echten Personen, Schulen oder Termine.
import {
  DEFAULT_COLLISION_CLASS,
  SCHEMA_VERSIONS,
  type CalendarEvent,
  type EventKind,
  type HortContainer,
  type RecurringEvent,
} from '../../src/types';
import type { Clock, IdFactory } from '../../src/features/calendar/logic';

export const T0 = '2026-12-02T10:00:00.000Z';
export const T1 = '2026-12-02T11:00:00.000Z';
/** Montag der KW 49/2026. */
export const MONDAY = '2026-11-30';
export const TUESDAY = '2026-12-01';
export const WEDNESDAY = '2026-12-02';

export const fixedClock = (iso: string = T1): Clock => () => iso;

export function counterIds(): IdFactory {
  let n = 0;
  return (prefix) => `${prefix}:test-${++n}`;
}

export function ev(
  id: string,
  kind: EventKind,
  startTime: string,
  endTime: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: T0,
    updatedAt: T0,
    title: kind,
    kind,
    collisionClass: DEFAULT_COLLISION_CLASS[kind],
    date: WEDNESDAY,
    startTime,
    endTime,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
    ...extra,
  };
}

export function hort(id: string, startTime: string, endTime: string, extra: Partial<HortContainer> = {}): HortContainer {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.hortContainer,
    createdAt: T0,
    updatedAt: T0,
    title: 'Hort',
    date: WEDNESDAY,
    startTime,
    endTime,
    recurringEventId: null,
    notes: null,
    ...extra,
  };
}

export function series(id: string, extra: Partial<RecurringEvent> = {}): RecurringEvent {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.recurringEvent,
    createdAt: T0,
    updatedAt: T0,
    title: 'Schwimmen',
    kind: 'sport',
    collisionClass: 'exklusiv',
    weekdays: [2],
    startTime: '15:00',
    endTime: '16:00',
    validFrom: '2026-09-01',
    validUntil: null,
    exceptionDates: [],
    active: true,
    ...extra,
  };
}
