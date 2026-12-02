// Lesen und Schreiben der Kalenderdaten in IndexedDB.

import type { AppSettings, IsoDate } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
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

/** Alle Serien sowie konkrete Eintraege und Horte von Montag bis Sonntag. */
export async function loadWeekData(db: EigenwaertsDatabase, monday: IsoDate): Promise<WeekData> {
  const dates = weekDates(monday);
  const from = dates[0] ?? monday;
  const to = dates[6] ?? monday;
  const repos = createRepositories(db);
  const [series, events, horts] = await Promise.all([
    repos.recurringEvents.list(),
    repos.calendarEvents.listByDateRange(from, to),
    repos.hortContainers.listByDateRange(from, to),
  ]);
  return { monday: from, series, events, horts };
}

/** Schreibt einen Schritt (vorwaerts) oder macht ihn rueckgaengig – alles in einer Transaktion. */
export async function persistChanges(db: EigenwaertsDatabase, changes: readonly Change[], direction: Direction): Promise<void> {
  const ordered = direction === 'forward' ? changes : [...changes].reverse();
  const tx = db.transaction(['calendarEvents', 'hortContainers', 'recurringEvents'], 'readwrite');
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
    }
  }
  await Promise.all([...ops, tx.done]);
}
