// Kollisionsregeln (Produktkonzept §10). Reine Pruefung, nichts wird veraendert.
//
// Paarweise Regeln (symmetrisch, gelten nur bei echter Ueberlappung am selben Tag):
//
//              exklusiv     aufgabe      rahmen       flexibel
//   exklusiv   abgelehnt    abgelehnt    erlaubt      Rueckfrage
//   aufgabe    abgelehnt    abgelehnt    erlaubt      Rueckfrage
//   rahmen     erlaubt      erlaubt      abgelehnt    erlaubt
//   flexibel   Rueckfrage   Rueckfrage   erlaubt      erlaubt
//
// "Rueckfrage": Geplante Freizeit wird nie still ersetzt; das Kind entscheidet.

import type { CalendarEvent, CollisionClass, HortContainer, Id, IsoDate, TimeOfDay } from '../../../types';
import {
  MIN_BLOCK_MINUTES,
  isOnGrid,
  minutesToTime,
  parseTimeOfDay,
  rangesOverlap,
  type DayBounds,
  type MinuteRange,
} from './time';

/** Alles, was im Kalender Zeit belegt und geprueft werden kann. */
export interface Placeable {
  id: Id;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  collisionClass: CollisionClass;
  title?: string;
}

/** HortContainer haben keine eigene collisionClass – sie sind immer 'rahmen'. */
export type PlacementItem = Placeable | CalendarEvent | HortContainer;

export function collisionClassOf(item: PlacementItem): CollisionClass {
  return 'collisionClass' in item ? item.collisionClass : 'rahmen';
}

export type PlacementRejectReason =
  | 'invalid_time'
  | 'too_short'
  | 'off_grid'
  | 'outside_day'
  | 'overlaps_exclusive'
  | 'covers_task'
  | 'overlaps_task'
  | 'overlaps_frame';

export type PlacementResult =
  | { ok: true; needsConfirmation: false }
  | {
      ok: true;
      needsConfirmation: true;
      reason: 'overlaps_flexible';
      message: string;
      /** Beteiligte flexible Eintraege (bei flexiblem Kandidaten: der Kandidat selbst). */
      overlapsFlexibleIds: Id[];
      /** Alle bestehenden Eintraege, um die es in der Rueckfrage geht. */
      confirmWithIds: Id[];
    }
  | { ok: false; reason: PlacementRejectReason; message: string; conflictWithIds: Id[] };

type PairOutcome = 'ok' | 'confirm' | Extract<PlacementRejectReason, 'overlaps_exclusive' | 'covers_task' | 'overlaps_task' | 'overlaps_frame'>;

/** Ergebnis fuer Kandidat-Klasse c gegen bestehende Klasse x. */
export function pairOutcome(c: CollisionClass, x: CollisionClass): PairOutcome {
  if (c === 'rahmen' || x === 'rahmen') return c === x ? 'overlaps_frame' : 'ok';
  if (c === 'flexibel' && x === 'flexibel') return 'ok';
  if (c === 'flexibel' || x === 'flexibel') return 'confirm';
  // nur noch exklusiv/aufgabe
  if (x === 'exklusiv') return 'overlaps_exclusive';
  if (c === 'exklusiv') return 'covers_task'; // exklusiv ueber Aufgabe
  return 'overlaps_task';
}

const REJECT_PRIORITY: readonly PlacementRejectReason[] = ['overlaps_exclusive', 'covers_task', 'overlaps_task', 'overlaps_frame'];

function named(title: string | undefined, fallback: string): string {
  return title && title.trim() !== '' ? title.trim() : fallback;
}

/** Kurze, freundliche Saetze – ohne Vorwurf, mit Hinweis, was man tun kann. */
export const PLACEMENT_MESSAGES = {
  invalid_time: () => 'Diese Uhrzeit passt nicht ganz. Magst du sie noch einmal einstellen?',
  too_short: () => `Ein Block dauert mindestens ${MIN_BLOCK_MINUTES} Minuten.`,
  off_grid: () => 'Blöcke beginnen und enden in 15-Minuten-Schritten.',
  outside_day: (bounds: DayBounds) =>
    `Dein Tag geht von ${minutesToTime(bounds.startMinutes)} bis ${minutesToTime(bounds.endMinutes)} Uhr. Such dir gern eine Zeit darin aus.`,
  overlaps_exclusive: (title?: string) =>
    `Um diese Zeit ist schon ${named(title, 'ein fester Termin')}. Such dir gern eine andere Zeit aus.`,
  covers_task: (title?: string) =>
    `Um diese Zeit ist schon ${named(title, 'eine Aufgabe')} geplant. Magst du sie vorher woanders hinlegen?`,
  overlaps_task: (title?: string) =>
    `Um diese Zeit ist schon ${named(title, 'eine Aufgabe')} geplant. Such dir gern eine freie Zeit aus.`,
  overlaps_frame: () => 'Hier gibt es schon eine Hortzeit.',
  confirm_cover_flexible: (title?: string) =>
    `Hier hattest du ${named(title, 'freie Zeit')} geplant. Möchtest du trotzdem hierhin planen?`,
  confirm_flexible_on_planned: (title?: string) =>
    `Um diese Zeit ist schon ${named(title, 'etwas')} geplant. Möchtest du trotzdem hierhin planen?`,
} as const;

function candidateRange(candidate: PlacementItem): MinuteRange | null {
  const start = parseTimeOfDay(candidate.startTime);
  const end = parseTimeOfDay(candidate.endTime);
  return start === null || end === null ? null : { start, end };
}

/**
 * Darf candidate so im Kalender liegen? existing darf Eintraege anderer Tage und den
 * Kandidaten selbst (gleiche id, z.B. beim Verschieben) enthalten – beides wird ignoriert.
 */
export function canPlace(
  candidate: PlacementItem,
  existing: readonly PlacementItem[],
  dayBounds: DayBounds,
): PlacementResult {
  const range = candidateRange(candidate);
  if (!range) return reject('invalid_time', PLACEMENT_MESSAGES.invalid_time(), []);
  if (range.end - range.start < MIN_BLOCK_MINUTES) return reject('too_short', PLACEMENT_MESSAGES.too_short(), []);
  if (!isOnGrid(range.start) || !isOnGrid(range.end)) return reject('off_grid', PLACEMENT_MESSAGES.off_grid(), []);
  if (range.start < dayBounds.startMinutes || range.end > dayBounds.endMinutes) {
    return reject('outside_day', PLACEMENT_MESSAGES.outside_day(dayBounds), []);
  }

  const cClass = collisionClassOf(candidate);
  const rejects = new Map<PlacementRejectReason, PlacementItem[]>();
  const confirms: PlacementItem[] = [];

  for (const other of existing) {
    if (other.id === candidate.id || other.date !== candidate.date) continue;
    const otherRange = candidateRange(other);
    if (!otherRange || !rangesOverlap(range, otherRange)) continue;
    const outcome = pairOutcome(cClass, collisionClassOf(other));
    if (outcome === 'ok') continue;
    if (outcome === 'confirm') confirms.push(other);
    else rejects.set(outcome, [...(rejects.get(outcome) ?? []), other]);
  }

  for (const reason of REJECT_PRIORITY) {
    const items = rejects.get(reason);
    if (!items) continue;
    const firstTitle = items[0]?.title;
    const message =
      reason === 'overlaps_exclusive'
        ? PLACEMENT_MESSAGES.overlaps_exclusive(firstTitle)
        : reason === 'covers_task'
          ? PLACEMENT_MESSAGES.covers_task(firstTitle)
          : reason === 'overlaps_task'
            ? PLACEMENT_MESSAGES.overlaps_task(firstTitle)
            : PLACEMENT_MESSAGES.overlaps_frame();
    return reject(reason, message, items.map((i) => i.id));
  }

  if (confirms.length > 0) {
    const candidateIsFlexible = cClass === 'flexibel';
    return {
      ok: true,
      needsConfirmation: true,
      reason: 'overlaps_flexible',
      message: candidateIsFlexible
        ? PLACEMENT_MESSAGES.confirm_flexible_on_planned(confirms[0]?.title)
        : PLACEMENT_MESSAGES.confirm_cover_flexible(confirms[0]?.title),
      overlapsFlexibleIds: candidateIsFlexible ? [candidate.id] : confirms.map((i) => i.id),
      confirmWithIds: confirms.map((i) => i.id),
    };
  }
  return { ok: true, needsConfirmation: false };
}

function reject(reason: PlacementRejectReason, message: string, conflictWithIds: Id[]): PlacementResult {
  return { ok: false, reason, message, conflictWithIds };
}
