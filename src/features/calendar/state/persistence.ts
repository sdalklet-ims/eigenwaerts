// Lesen und Schreiben der Kalenderdaten in IndexedDB.

import type { AppSettings, AssignmentPackage, CalendarEvent, ExamLearningPackage, Id, IsoDate, PackageStatus } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { examMarkPlacements } from '../../exams/logic/calendar';
import { DEFAULT_DAY_BOUNDS, isOnGrid, makeDayBounds, weekDates, type DayBounds } from '../logic';
import type { Change, Direction, WeekData } from './weekData';

/**
 * Standard-Tageszeiten, solange in AppSettings nichts (Gueltiges) steht.
 * Eine Einstellungsoberflaeche folgt mit dem Profil (Phase 4).
 */
export const DEFAULT_DAY_START = '07:00';
export const DEFAULT_DAY_END = '20:00';

/** Tagesgrenzen aus den Einstellungen; ungueltige oder fehlende Werte → 07:00–20:00. */
export function boundsFromSettings(settings: Pick<AppSettings, 'dayStart' | 'dayEnd'> | undefined): DayBounds {
  if (!settings) return DEFAULT_DAY_BOUNDS;
  try {
    const b = makeDayBounds(settings.dayStart, settings.dayEnd);
    return isOnGrid(b.startMinutes) && isOnGrid(b.endMinutes) ? b : DEFAULT_DAY_BOUNDS;
  } catch {
    return DEFAULT_DAY_BOUNDS;
  }
}

export async function loadDayBounds(db: EigenwaertsDatabase): Promise<DayBounds> {
  return boundsFromSettings(await createRepositories(db).settings.get());
}

/** Vorgabe fuer die Dauer einer neuen Lernzeit (Phase 4: Einstellung „Standard-Paketlänge“). */
export const DEFAULT_LEARN_MINUTES = 30;

/** Standard-Paketlaenge aus den Einstellungen (Vielfaches von 15, 15–120), sonst 30 Minuten. */
export function learnMinutesFromSettings(settings: Pick<AppSettings, 'defaultPackageMinutes'> | undefined): number {
  const m = settings?.defaultPackageMinutes;
  return typeof m === 'number' && Number.isInteger(m) && m >= 15 && m <= 120 && m % 15 === 0 ? m : DEFAULT_LEARN_MINUTES;
}

/** Tagesgrenzen und Lernzeit-Vorgabe in einem Lesezugriff. */
export async function loadCalendarSettings(db: EigenwaertsDatabase): Promise<{ bounds: DayBounds; learnMinutes: number }> {
  const settings = await createRepositories(db).settings.get();
  return { bounds: boundsFromSettings(settings), learnMinutes: learnMinutesFromSettings(settings) };
}

/**
 * Alle Serien sowie konkrete Eintraege und Horte von Montag bis Sonntag, dazu die
 * Zeitmarken (Startfelder) der Klassenarbeiten mit Uhrzeit in dieser Woche.
 */
export async function loadWeekData(db: EigenwaertsDatabase, monday: IsoDate): Promise<WeekData> {
  const dates = weekDates(monday);
  const from = dates[0] ?? monday;
  const to = dates[6] ?? monday;
  const repos = createRepositories(db);
  const [series, events, horts, exams] = await Promise.all([
    repos.recurringEvents.list(),
    repos.calendarEvents.listByDateRange(from, to),
    repos.hortContainers.listByDateRange(from, to),
    db.getAllFromIndex('exams', 'byDate', IDBKeyRange.bound(from, to)),
  ]);
  return { monday: from, series, events, horts, marks: examMarkPlacements(exams) };
}

/**
 * Ein Schritt passt nicht mehr zum gespeicherten Stand (z. B. wurde ein Paket, das der
 * Schritt anlegen oder entfernen wuerde, inzwischen angefangen oder eingeplant).
 * Dann wird nichts geschrieben.
 */
export class StepConflictError extends Error {
  constructor() {
    super('Planungsschritt passt nicht mehr zum gespeicherten Stand.');
    this.name = 'StepConflictError';
  }
}

type PackageChange = Extract<Change, { store: 'assignmentPackages' | 'examLearningPackages' }>;

/** Was beide Paketarten gemeinsam haben (Hausaufgabenpakete und Lernpakete). */
interface PackageLike {
  status: PackageStatus;
  calendarEventId: Id | null;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Feldweise Anwendung einer Paket-Aenderung: nur Felder, die der Schritt selbst geaendert
 * hat, werden auf den Zielstand gesetzt; alles andere (z. B. ein spaeter gesetzter Status)
 * bleibt. Anlegen/Entfernen nur, wenn der gespeicherte Stand noch zum Schritt passt.
 * Liefert den zu schreibenden Datensatz (null = loeschen, undefined = nichts tun).
 */
export function resolvePackageWrite<P extends PackageLike>(
  change: { before: P | null; after: P | null },
  direction: Direction,
  current: P | undefined,
): P | null | undefined {
  const expected = direction === 'forward' ? change.before : change.after;
  const target = direction === 'forward' ? change.after : change.before;
  if (expected === null) {
    // Schritt legt das Paket an.
    if (current && target && !sameJson(current, target)) throw new StepConflictError();
    return target;
  }
  if (!current) {
    if (target === null) return undefined; // schon weg
    throw new StepConflictError(); // das Paket gibt es nicht mehr
  }
  if (target === null) {
    // Schritt entfernt das Paket: nur, wenn niemand daran weitergearbeitet hat.
    if (current.status !== expected.status || current.calendarEventId !== expected.calendarEventId) {
      throw new StepConflictError();
    }
    return null;
  }
  const next: Record<string, unknown> = { ...(current as unknown as Record<string, unknown>) };
  const keys = new Set([...Object.keys(expected), ...Object.keys(target)]);
  for (const key of keys) {
    const from = (expected as unknown as Record<string, unknown>)[key];
    const to = (target as unknown as Record<string, unknown>)[key];
    if (!sameJson(from, to)) next[key] = to;
  }
  return next as unknown as P;
}

function isPackageChange(c: Change): c is PackageChange {
  return c.store === 'assignmentPackages' || c.store === 'examLearningPackages';
}

/** Schreibt einen Schritt (vorwaerts) oder macht ihn rueckgaengig – alles in einer Transaktion. */
export async function persistChanges(db: EigenwaertsDatabase, changes: readonly Change[], direction: Direction): Promise<void> {
  const ordered = direction === 'forward' ? changes : [...changes].reverse();
  const tx = db.transaction(['calendarEvents', 'hortContainers', 'recurringEvents', 'assignmentPackages', 'examLearningPackages'], 'readwrite');
  // Pakete zuerst lesen und pruefen; bei einem Widerspruch wird nichts geschrieben.
  const packageWrites = new Map<PackageChange, AssignmentPackage | ExamLearningPackage | null | undefined>();
  try {
    for (const c of ordered) {
      if (!isPackageChange(c)) continue;
      if (c.store === 'assignmentPackages') {
        const current = await tx.objectStore('assignmentPackages').get(c.id);
        packageWrites.set(c, resolvePackageWrite(c, direction, current));
      } else {
        const current = await tx.objectStore('examLearningPackages').get(c.id);
        packageWrites.set(c, resolvePackageWrite(c, direction, current));
      }
    }
  } catch (error) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw error;
  }
  const ops: Promise<unknown>[] = [];
  for (const c of ordered) {
    switch (c.store) {
      case 'calendarEvents': {
        const value = direction === 'forward' ? c.after : c.before;
        ops.push(value ? tx.objectStore('calendarEvents').put(value) : tx.objectStore('calendarEvents').delete(c.id));
        break;
      }
      case 'hortContainers': {
        const value = direction === 'forward' ? c.after : c.before;
        ops.push(value ? tx.objectStore('hortContainers').put(value) : tx.objectStore('hortContainers').delete(c.id));
        break;
      }
      case 'recurringEvents': {
        const value = direction === 'forward' ? c.after : c.before;
        ops.push(value ? tx.objectStore('recurringEvents').put(value) : tx.objectStore('recurringEvents').delete(c.id));
        break;
      }
      case 'assignmentPackages': {
        const value = packageWrites.get(c) as AssignmentPackage | null | undefined;
        if (value === undefined) break;
        ops.push(value ? tx.objectStore('assignmentPackages').put(value) : tx.objectStore('assignmentPackages').delete(c.id));
        break;
      }
      case 'examLearningPackages': {
        const value = packageWrites.get(c) as ExamLearningPackage | null | undefined;
        if (value === undefined) break;
        ops.push(value ? tx.objectStore('examLearningPackages').put(value) : tx.objectStore('examLearningPackages').delete(c.id));
        break;
      }
    }
  }
  await Promise.all([...ops, tx.done]);
}

export interface PackageSnapshot {
  packages: readonly AssignmentPackage[];
  events: readonly CalendarEvent[];
  /** Lernpakete der Klassenarbeiten (Phase 5); fehlt = nicht betrachtet. */
  examPackages?: readonly ExamLearningPackage[];
}

/** Alle Pakete (beider Arten) und Kalendereintraege (fuer Vorher/Nachher-Schnappschuesse von Paket-Schritten). */
export async function readPackageSnapshot(
  db: EigenwaertsDatabase,
): Promise<{ packages: AssignmentPackage[]; events: CalendarEvent[]; examPackages: ExamLearningPackage[] }> {
  const tx = db.transaction(['assignmentPackages', 'calendarEvents', 'examLearningPackages'], 'readonly');
  const [packages, events, examPackages] = await Promise.all([
    tx.objectStore('assignmentPackages').getAll(),
    tx.objectStore('calendarEvents').getAll(),
    tx.objectStore('examLearningPackages').getAll(),
  ]);
  await tx.done;
  return { packages, events, examPackages };
}

/** Unterschied zweier Schnappschuesse als Aenderungsliste (nur geaenderte Datensaetze). */
export function diffPackageSnapshots(before: PackageSnapshot, after: PackageSnapshot): Change[] {
  const changes: Change[] = [];
  const diff = <T extends { id: Id }>(a: readonly T[], b: readonly T[], push: (id: Id, x: T | null, y: T | null) => void) => {
    const am = new Map(a.map((x) => [x.id, x]));
    const bm = new Map(b.map((x) => [x.id, x]));
    for (const id of [...new Set([...am.keys(), ...bm.keys()])].sort()) {
      const x = am.get(id) ?? null;
      const y = bm.get(id) ?? null;
      if (!sameJson(x, y)) push(id, x, y);
    }
  };
  diff(before.events, after.events, (id, x, y) => changes.push({ store: 'calendarEvents', id, before: x, after: y }));
  diff(before.packages, after.packages, (id, x, y) => changes.push({ store: 'assignmentPackages', id, before: x, after: y }));
  if (before.examPackages && after.examPackages) {
    diff(before.examPackages, after.examPackages, (id, x, y) => changes.push({ store: 'examLearningPackages', id, before: x, after: y }));
  }
  return changes;
}
