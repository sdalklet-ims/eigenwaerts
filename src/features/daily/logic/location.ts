// Lernort (rein): geplant (aus dem Kalender) und tatsaechlich angegeben (aus der
// Tagesreflexion) – immer getrennt. Es wird nichts erfunden: ein tatsaechlicher Lernort
// existiert nur, wenn das Kind ihn angegeben hat.
//
// Regel geplanter Lernort: 'hort', wenn der Paket-Eintrag vollstaendig in einem Hort-Rahmen
// desselben Tages liegt; sonst 'zuhause' (auch bei nur teilweiser Ueberlappung).

import type {
  CalendarEvent,
  DailyLocation,
  DailyReflection,
  HortContainer,
  IsoDate,
  PackageRef,
} from '../../../types';
import { rangeContains, rangeOf } from '../../calendar/logic';

export type PlannedLocation = 'hort' | 'zuhause';

export function plannedLocationOf(
  event: Pick<CalendarEvent, 'date' | 'startTime' | 'endTime'>,
  horts: readonly Pick<HortContainer, 'date' | 'startTime' | 'endTime'>[],
): PlannedLocation {
  const r = rangeOf(event);
  return horts.some((h) => h.date === event.date && rangeContains(rangeOf(h), r)) ? 'hort' : 'zuhause';
}

export interface PlannedLocationEntry {
  date: IsoDate;
  ref: PackageRef;
  eventId: string;
  location: PlannedLocation;
}

export interface ReportedLocationEntry {
  date: IsoDate;
  location: DailyLocation;
}

export interface LearningLocations {
  /** Je eingeplantem Paket (Hausaufgabe oder Lernpaket) der geplante Ort. */
  planned: PlannedLocationEntry[];
  /** Nur Tage, an denen das Kind einen Lernort angegeben hat. */
  reported: ReportedLocationEntry[];
  plannedCounts: Record<PlannedLocation, number>;
  reportedCounts: Record<DailyLocation, number>;
}

/**
 * Geplante und angegebene Lernorte in einem Zeitraum (einschliesslich from/to).
 * events: Kalendereintraege (nur solche mit packageRef zaehlen); horts: alle Horte des
 * Zeitraums inklusive Serien-Vorkommen (siehe services/location).
 */
export function collectLearningLocations(
  input: {
    events: readonly CalendarEvent[];
    horts: readonly HortContainer[];
    reflections: readonly Pick<DailyReflection, 'date' | 'location'>[];
  },
  from: IsoDate,
  to: IsoDate,
): LearningLocations {
  const inRange = (d: IsoDate) => d >= from && d <= to;
  const planned: PlannedLocationEntry[] = input.events
    .filter((e) => e.packageRef !== null && inRange(e.date))
    .map((e) => ({ date: e.date, ref: e.packageRef as PackageRef, eventId: e.id, location: plannedLocationOf(e, input.horts) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.eventId.localeCompare(b.eventId));
  const reported: ReportedLocationEntry[] = input.reflections
    .filter((r) => inRange(r.date) && r.location != null)
    .map((r) => ({ date: r.date, location: r.location as DailyLocation }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const plannedCounts: Record<PlannedLocation, number> = { hort: 0, zuhause: 0 };
  for (const p of planned) plannedCounts[p.location]++;
  const reportedCounts: Record<DailyLocation, number> = { hort: 0, zuhause: 0, beides: 0, 'weiss-nicht': 0 };
  for (const r of reported) reportedCounts[r.location]++;
  return { planned, reported, plannedCounts, reportedCounts };
}
