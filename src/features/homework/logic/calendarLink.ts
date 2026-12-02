// Verknuepfung Paket ↔ Kalendereintrag (rein). Geprueft wird ausschliesslich mit der
// bestehenden Kalenderlogik (canPlace, assignHortContainers).
//
// - Einplanen verlangt eine Zeitschaetzung; Dauer = plannedMinutes.
// - Ein Paket hat hoechstens einen Kalendereintrag (calendarEventId); der Eintrag verweist
//   per packageRef zurueck. Der Paketstatus ist die einzige Quelle der Wahrheit fuer
//   "erledigt" – der Eintrag selbst traegt keinen Status.

import {
  SCHEMA_VERSIONS,
  type AssignmentPackage,
  type CalendarEvent,
  type HortContainer,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type Subject,
  type TimeOfDay,
  type WeeklyAssignment,
} from '../../../types';
import {
  PLACEMENT_MESSAGES,
  assignHortContainers,
  canPlace,
  minutesToTime,
  parseTimeOfDay,
  type DayBounds,
  type IdFactory,
  type PlacementItem,
  type PlacementRejectReason,
} from '../../calendar/logic';
import { ESTIMATE_MESSAGES, isEstimated } from './estimate';
import { formatPages } from './pages';
import { subjectColorVar } from './subjects';

/** Titel eines Paket-Eintrags: Fachname plus Seiten, z. B. „Mathematik S. 24–25“. */
export function packageEventTitle(
  pkg: Pick<AssignmentPackage, 'pages' | 'title'>,
  assignment: Pick<WeeklyAssignment, 'subject'>,
  subject?: Pick<Subject, 'name'>,
): string {
  const name = subject?.name ?? assignment.subject;
  if (pkg.title && pkg.title.trim() !== '') return `${name}: ${pkg.title.trim()}`;
  const pages = formatPages(pkg.pages);
  return pages ? `${name} ${pages}` : name;
}

/** Farbe (CSS-Variable) eines Paket-Eintrags aus dem Fach. */
export function packageEventColorVar(subject: Pick<Subject, 'color'> | undefined): string {
  return subjectColorVar(subject?.color);
}

export type SchedulingRejectReason = PlacementRejectReason | 'needs_estimate' | 'not_found' | 'withdrawn';

export type SchedulingPlan =
  | { ok: true; event: CalendarEvent }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string; confirmWithIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: SchedulingRejectReason; message: string; conflictWithIds: Id[] };

export interface PlacementInput {
  date: IsoDate;
  startTime: TimeOfDay;
  /** Alle bestehenden Eintraege/Horte (andere Tage werden von canPlace ignoriert). */
  existing: readonly PlacementItem[];
  /** Horte (fuer die Zuordnung hortContainerId). */
  horts: readonly HortContainer[];
  bounds: DayBounds;
  /** Das Kind hat der Rueckfrage (geplante Freizeit) zugestimmt. */
  confirmed?: boolean;
}

function rejectPlan(reason: SchedulingRejectReason, message: string, conflictWithIds: Id[] = []): SchedulingPlan {
  return { ok: false, needsConfirmation: false, reason, message, conflictWithIds };
}

/** Endzeit = Start + Minuten; null, wenn die Startzeit ungueltig ist oder ueber Mitternacht geht. */
function endTimeOf(startTime: TimeOfDay, minutes: number): TimeOfDay | null {
  const start = parseTimeOfDay(startTime);
  if (start === null || start + minutes > 1440) return null;
  return minutesToTime(start + minutes);
}

function checkPlacement(candidate: CalendarEvent, input: PlacementInput): SchedulingPlan {
  const place = canPlace(candidate, input.existing, input.bounds);
  if (!place.ok) return rejectPlan(place.reason, place.message, place.conflictWithIds);
  if (place.needsConfirmation && !input.confirmed) {
    return { ok: false, needsConfirmation: true, reason: 'overlaps_flexible', message: place.message, confirmWithIds: place.confirmWithIds };
  }
  const [withHort] = assignHortContainers([candidate], input.horts).events;
  return { ok: true, event: withHort ?? candidate };
}

/** Neuer Kalendereintrag fuer ein Paket (noch nicht gespeichert). */
export function planPackagePlacement(
  pkg: AssignmentPackage,
  assignment: WeeklyAssignment,
  subject: Subject | undefined,
  input: PlacementInput,
  now: IsoDateTime,
  makeId: IdFactory,
): SchedulingPlan {
  if (assignment.withdrawn) return rejectPlan('withdrawn', 'Diese Aufgabe steht nicht mehr im Wochenplan.');
  if (!isEstimated(pkg)) return rejectPlan('needs_estimate', ESTIMATE_MESSAGES.needed);
  const endTime = endTimeOf(input.startTime, pkg.plannedMinutes);
  if (!endTime) return rejectPlan('outside_day', PLACEMENT_MESSAGES.outside_day(input.bounds));
  const event: CalendarEvent = {
    id: makeId('termin'),
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: now,
    updatedAt: now,
    title: packageEventTitle(pkg, assignment, subject),
    kind: 'aufgabe',
    collisionClass: 'aufgabe',
    date: input.date,
    startTime: input.startTime,
    endTime,
    recurringEventId: null,
    packageRef: { type: 'assignmentPackage', id: pkg.id },
    hortContainerId: null,
    notes: null,
  };
  return checkPlacement(event, input);
}

/**
 * Verschiebt einen Paket-Eintrag (nur der Eintrag aendert sich, das Paket nicht).
 * minutes: neue Dauer (z. B. nach neuer Schaetzung); ohne Angabe bleibt die Dauer.
 */
export function planPackageEventChange(
  event: CalendarEvent,
  input: PlacementInput,
  now: IsoDateTime,
  minutes?: number,
): SchedulingPlan {
  const start = parseTimeOfDay(event.startTime);
  const end = parseTimeOfDay(event.endTime);
  const duration = minutes ?? (start !== null && end !== null ? end - start : 0);
  const endTime = endTimeOf(input.startTime, duration);
  if (!endTime) return rejectPlan('outside_day', PLACEMENT_MESSAGES.outside_day(input.bounds));
  const candidate: CalendarEvent = { ...event, date: input.date, startTime: input.startTime, endTime, updatedAt: now };
  return checkPlacement(candidate, input);
}
