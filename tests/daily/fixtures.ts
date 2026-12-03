// Fantasiedaten fuer „Heute“ (Phase 6). Keine echten Personen, Schulen oder Plaene.
import { expect } from 'vitest';
import { STORE_NAMES, type EigenwaertsDatabase, type StoreName } from '../../src/storage';
import { SCHEMA_VERSIONS, type CalendarEvent, type RecurringEvent, type WeekPlanFile } from '../../src/types';
import { importLocalWeekFile, schedulePackage, setPackageMinutes } from '../../src/features/homework/services';
import { createExamPackage, scheduleExamPackage } from '../../src/features/exams/services';
import { plans } from '../helpers';

export const T0 = '2026-12-02T10:00:00.000Z';
export const T1 = '2026-12-02T11:00:00.000Z';
export const KW49 = '2026-KW49';
export const MONDAY = '2026-11-30';
/** Mittwoch KW49 – „heute“ in den meisten Tests. */
export const WED = '2026-12-02';
export const THU = '2026-12-03';
export const FRI = '2026-12-04';
export const SAT = '2026-12-05';
export const NEXT_MON = '2026-12-07';

export const A_MA = `${KW49}:2026-KW49-MA-01`;
export const A_DE = `${KW49}:2026-KW49-DE-01`;
export const A_MA_FREI = `${KW49}:2026-KW49-MA-02`;
export const PKG_MA = `paket:${A_MA}`;
export const PKG_DE = `paket:${A_DE}`;
export const PKG_MA_FREI = `paket:${A_MA_FREI}`;
/** Mathearbeit (Fr 11. Dez, ohne Uhrzeit) aus KW49/KW50. */
export const EX_MA = 'EX-2026-12-11-MA';
/** Erfundene Arbeiten am Mittwoch: mit Uhrzeit (Zeitmarke) und ohne (Tageshinweis). */
export const EX_SU = 'EX-2026-12-02-SU';
export const EX_EN = 'EX-2026-12-02-EN';

export function counterIds() {
  let n = 0;
  return (prefix: string) => `${prefix}:test-${++n}`;
}

export function opts(today: string = WED, clock: string = T1) {
  return { clock: () => clock, makeId: counterIds(), today: () => today };
}

/** KW49 mit Abgabedatum fuer Deutsch (Fr 4. Dez) und zwei erfundenen Arbeiten am Mittwoch. */
export function kw49(): WeekPlanFile {
  const plan = plans.kw49r1();
  const de = plan.tasks.find((t) => t.id === '2026-KW49-DE-01');
  if (de) de.dueDate = FRI;
  plan.exams.push(
    { id: EX_SU, subject: 'Sachunterricht', date: WED, time: '10:00', title: 'Sachkundetest', topics: [], notes: null },
    { id: EX_EN, subject: 'Englisch', date: WED, time: null, title: 'Vokabeltest', topics: [], notes: null },
  );
  return plan;
}

export function series(id: string, title: string, kind: RecurringEvent['kind'], start: string, end: string): RecurringEvent {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.recurringEvent,
    createdAt: T0,
    updatedAt: T0,
    title,
    kind,
    collisionClass: kind === 'hort' ? 'rahmen' : 'exklusiv',
    weekdays: [1, 2, 3, 4, 5],
    startTime: start,
    endTime: end,
    validFrom: '2026-09-01',
    validUntil: null,
    exceptionDates: [],
    active: true,
  };
}

export function entry(id: string, date: string, title: string, kind: CalendarEvent['kind'], start: string, end: string): CalendarEvent {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: T0,
    updatedAt: T0,
    title,
    kind,
    collisionClass: kind === 'spielen' || kind === 'freizeit' ? 'flexibel' : 'exklusiv',
    date,
    startTime: start,
    endTime: end,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
  };
}

/** Importiert KW49 (+ KW50), legt Schule/Hort-Serien, Sport, Spielen und Schaetzungen an. */
export async function seed(db: EigenwaertsDatabase): Promise<{ learnPkgId: string }> {
  const o = opts();
  for (const plan of [kw49(), plans.kw50r1()]) {
    const r = await importLocalWeekFile(db, JSON.stringify(plan), o);
    if (!r.ok) throw new Error(r.message);
  }
  await db.put('recurringEvents', series('serie:schule', 'Schule', 'schule', '08:00', '13:00'));
  await db.put('recurringEvents', series('serie:hort', 'Hort', 'hort', '13:00', '16:00'));
  await db.put('calendarEvents', entry('termin:sport', WED, 'Sport', 'sport', '16:30', '17:30'));
  await db.put('calendarEvents', entry('termin:spielen', WED, 'Spielen', 'spielen', '17:30', '18:30'));
  for (const [id, m] of [
    [PKG_MA, 30],
    [PKG_DE, 30],
    [PKG_MA_FREI, 15],
  ] as const) {
    const r = await setPackageMinutes(db, id, m, o);
    if (!r.ok) throw new Error(r.message);
  }
  const learn = await createExamPackage(db, EX_MA, { title: 'Einmaleins üben', plannedMinutes: 30 }, o);
  if (!learn.ok) throw new Error(learn.message);
  return { learnPkgId: learn.pkg.id };
}

/** Plant am Mittwoch: Mathe 14:00 und Lernpaket 15:00 (im Hort), Deutsch 18:30 (zu Hause). */
export async function planWednesday(db: EigenwaertsDatabase, learnPkgId: string): Promise<void> {
  const o = opts();
  const results = [
    await schedulePackage(db, PKG_MA, { date: WED, startTime: '14:00' }, o),
    await scheduleExamPackage(db, learnPkgId, { date: WED, startTime: '15:00' }, o),
    await schedulePackage(db, PKG_DE, { date: WED, startTime: '18:30' }, o),
  ];
  for (const r of results) if (!r.ok) throw new Error(r.message);
}

/** Inhalt aller Stores (ausser den genannten), um „nichts passiert automatisch“ zu pruefen. */
export async function dumpStores(db: EigenwaertsDatabase, except: StoreName[] = []): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const name of STORE_NAMES) if (!except.includes(name)) out[name] = await db.getAll(name);
  return out;
}

/** Woerter, die nie in Texten fuer das Kind stehen (Druck, Vorwurf, Wertung, Gamification). */
export const FORBIDDEN_WORDS = [
  'zu spät',
  'überfällig',
  'dringend',
  'sofort',
  'schnell',
  'leider',
  'versäumt',
  'verpasst',
  'achtung',
  'warnung',
  'nur noch',
  'versagt',
  'anstrengen',
  'fleißig',
  'serie',
  'punkte',
  'faul',
  'schlecht',
  'falsch',
  '%',
];

export function expectFriendly(text: string): void {
  const lower = text.toLowerCase();
  for (const w of FORBIDDEN_WORDS) expect(lower, `„${text}“ enthält „${w}“`).not.toContain(w);
}

/** Alle Strings eines (verschachtelten) Objekts. */
export function allStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(allStrings);
  return [];
}
