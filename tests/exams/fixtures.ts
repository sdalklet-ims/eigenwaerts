// Fantasiedaten fuer die Klassenarbeiten (Phase 5). Keine echten Personen, Schulen oder Plaene.
import { SCHEMA_VERSIONS, type CalendarEvent, type Exam, type HortContainer, type WeekPlanFile } from '../../src/types';
import { clone, plans } from '../helpers';

export const T0 = '2026-12-02T10:00:00.000Z';
export const T1 = '2026-12-02T11:00:00.000Z';
/** Mittwoch in KW49 – „heute“ in den meisten Tests. */
export const TODAY = '2026-12-02';
export const KW49 = '2026-KW49';
export const KW50 = '2026-KW50';
export const KW51 = '2026-KW51';
export const MONDAY_KW49 = '2026-11-30';
export const MONDAY_KW50 = '2026-12-07';
export const MONDAY_KW51 = '2026-12-14';
export const TUESDAY_KW50 = '2026-12-08';
/** Mathearbeit aus KW49 und KW50 (Fr 11. Dez, ohne Uhrzeit). */
export const EX_MA = 'EX-2026-12-11-MA';
/** Diktat aus KW50 (Mi 16. Dez, also KW51, ohne Uhrzeit). */
export const EX_DE = 'EX-2026-12-16-DE';

export function counterIds() {
  let n = 0;
  return (prefix: string) => `${prefix}:test-${++n}`;
}

export function opts(today: string = TODAY, clock: string = T1) {
  return { clock: () => clock, makeId: counterIds(), today: () => today };
}

/** KW50 als Revision 2 mit geaenderter Mathearbeit (Uhrzeit und ein Thema mehr). */
export function kw50r2WithExamChange(change: Partial<WeekPlanFile['exams'][number]> = {}): WeekPlanFile {
  const plan = plans.kw50r1();
  plan.revision = 2;
  plan.exams = plan.exams.map((e) =>
    e.id === EX_MA ? { ...e, time: '08:00', topics: [...e.topics, 'Geometrie'], ...change } : e,
  );
  return plan;
}

export function school(date: string, start = '08:00', end = '13:00'): CalendarEvent {
  return {
    id: `termin:schule-${date}`,
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: T0,
    updatedAt: T0,
    title: 'Schule',
    kind: 'schule',
    collisionClass: 'exklusiv',
    date,
    startTime: start,
    endTime: end,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
  };
}

export function hort(date: string, start = '13:00', end = '16:00'): HortContainer {
  return {
    id: `hort:${date}`,
    schemaVersion: SCHEMA_VERSIONS.hortContainer,
    createdAt: T0,
    updatedAt: T0,
    title: 'Hort',
    date,
    startTime: start,
    endTime: end,
    recurringEventId: null,
    notes: null,
  };
}

export function play(date: string, start: string, end: string): CalendarEvent {
  return { ...school(date, start, end), id: `termin:spielen-${date}`, title: 'Spielen', kind: 'spielen', collisionClass: 'flexibel' };
}

/** Pure Test-Pruefung ohne Datenbank. */
export function examOf(extra: Partial<Exam> = {}): Exam {
  return clone({
    id: EX_MA,
    schemaVersion: SCHEMA_VERSIONS.exam,
    createdAt: T0,
    updatedAt: T0,
    source: 'import',
    weekId: KW49,
    revision: 1,
    firstWeekId: KW49,
    weekIds: [KW49],
    subject: 'Mathematik',
    date: '2026-12-11',
    time: null,
    title: 'Mathearbeit',
    topics: ['Einmaleins', 'Division mit Rest'],
    notes: '',
    importedAt: T0,
    withdrawn: null,
    ...extra,
  } satisfies Exam);
}
