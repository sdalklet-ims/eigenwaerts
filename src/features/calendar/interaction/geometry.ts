// Umrechnung Zeiger-Position → Zielzeit beim Ziehen. Nutzt die getestete Kalenderlogik
// (moveEvent/resizeEvent: 15-Min-Fang, Mindestdauer, Tagesgrenzen).

import {
  minutesToTime,
  moveEvent,
  pixelToMinutes,
  rangeOf,
  resizeEvent,
  type DayBounds,
  type MinuteRange,
} from '../logic';

export type DragMode = 'move' | 'resize-start' | 'resize-end';

export interface ColumnBox {
  dayIndex: number;
  left: number;
  right: number;
  /** Oberkante des Tageskoerpers (Bildschirmkoordinaten, inkl. Scroll). */
  top: number;
}

/** Spalte unter x; links/rechts ausserhalb → naechste Spalte. */
export function columnAt(x: number, columns: readonly ColumnBox[]): ColumnBox | null {
  if (columns.length === 0) return null;
  const inside = columns.find((c) => x >= c.left && x < c.right);
  if (inside) return inside;
  return columns.reduce((best, c) => {
    const d = Math.min(Math.abs(x - c.left), Math.abs(x - c.right));
    const bd = Math.min(Math.abs(x - best.left), Math.abs(x - best.right));
    return d < bd ? c : best;
  });
}

/** Minute (ungerundet) an Bildschirmhoehe y in einer Spalte. */
export function minuteAt(y: number, column: Pick<ColumnBox, 'top'>, pxPerHour: number, bounds: DayBounds): number {
  return pixelToMinutes(y - column.top, pxPerHour, bounds.startMinutes);
}

const NO_CLOCK = () => '';

function asEntry(range: MinuteRange) {
  return { date: '', startTime: minutesToTime(range.start), endTime: minutesToTime(range.end), updatedAt: '' };
}

/**
 * Zielzeit beim Verschieben: grabOffset = Abstand (Minuten) vom Blockbeginn zum Finger
 * beim Anfassen. Ergebnis gerastert, Dauer bleibt, innerhalb des Tages.
 */
export function moveTarget(origin: MinuteRange, grabOffsetMin: number, pointerMin: number, bounds: DayBounds): MinuteRange {
  const delta = pointerMin - grabOffsetMin - origin.start;
  return rangeOf(moveEvent(asEntry(origin), delta, '', NO_CLOCK, bounds));
}

/** Zielzeit beim Ziehen eines Griffs (Gegenkante fest, mind. 15 Min). */
export function resizeTarget(origin: MinuteRange, edge: 'start' | 'end', pointerMin: number, bounds: DayBounds): MinuteRange {
  return rangeOf(resizeEvent(asEntry(origin), edge, pointerMin, NO_CLOCK, bounds));
}

/** Griffe: sichtbar klein, Trefferflaeche mind. 44 px, bei kurzen Bloecken ganz ausserhalb. */
export const HANDLE_HIT_PX = 44;

export function handleHitArea(blockHeightPx: number): { inward: number; outward: number } {
  const inward = blockHeightPx >= 60 ? 14 : 0;
  return { inward, outward: HANDLE_HIT_PX - inward };
}
