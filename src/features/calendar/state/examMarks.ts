// Zeitmarken der Klassenarbeiten im Kalender (Phase 5, Stufe 2).
//
// Eine Zeitmarke ist kein Eintrag: Sie belegt fuer die Pruefung nur das 15-Min-Startfeld
// (exams/logic/calendar, examMarkPlacement). Pakete pruefen sie ueber packagePlacementItems
// wie einen festen Termin. Fuer normale Eintraege gilt (Entscheidung, docs/entscheidungen.md):
// - Schule darf die Marke enthalten – die Arbeit findet ja in der Schule statt.
// - Hort (Rahmen) darf sie enthalten, wie bei allen anderen Eintraegen.
// - Alles andere (Lernzeit, Sport, Freizeit, Sonstiges …) wird freundlich abgelehnt,
//   auch flexible Freizeit (keine Rueckfrage: die Arbeit laesst sich nicht verschieben).

import type { CollisionClass, EventKind } from '../../../types';
import { EXAM_CALENDAR_TEXTS } from '../../exams/logic/calendar';
import { rangeOf, rangesOverlap, type Placeable, type PlacementItem, type PlacementResult } from '../logic';

/** Darf ein Eintrag dieser Art eine Zeitmarke ueberdecken? */
export function mayCoverExamMark(kind: EventKind | null, collisionClass: CollisionClass): boolean {
  return collisionClass === 'rahmen' || kind === 'schule' || kind === 'hort';
}

/** Erste Zeitmarke, die der Kandidat ueberdeckt (gleicher Tag, echte Ueberlappung). */
export function coveredExamMark(candidate: Pick<PlacementItem, 'date' | 'startTime' | 'endTime'>, marks: readonly Placeable[]): Placeable | null {
  const range = rangeOf(candidate);
  return marks.find((m) => m.date === candidate.date && rangesOverlap(range, rangeOf(m))) ?? null;
}

/**
 * Ergaenzt ein canPlace-Ergebnis um die Zeitmarken: Ist der Eintrag sonst erlaubt, ueberdeckt
 * er aber den Beginn einer Klassenarbeit, wird er freundlich abgelehnt.
 */
export function checkExamMarks(
  place: PlacementResult,
  candidate: Pick<PlacementItem, 'date' | 'startTime' | 'endTime'>,
  kind: EventKind | null,
  collisionClass: CollisionClass,
  marks: readonly Placeable[],
): PlacementResult {
  if (!place.ok || marks.length === 0 || mayCoverExamMark(kind, collisionClass)) return place;
  const mark = coveredExamMark(candidate, marks);
  if (!mark) return place;
  return { ok: false, reason: 'overlaps_exclusive', message: EXAM_CALENDAR_TEXTS.markBlocked(mark.title ?? ''), conflictWithIds: [mark.id] };
}
