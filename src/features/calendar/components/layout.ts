// Reine Layout-Berechnung für einen Tag: Position, Höhe, Spalten bei Überlappung, Verschachtelung.

import type { GridBlock } from './types';

export interface Placement {
  top: number;
  height: number;
  left: string;
  width: string;
  zIndex: number;
}

export interface PlacedBlock {
  block: GridBlock;
  placement: Placement;
}

/** Abstand zum Spaltenrand in px. */
const EDGE_PX = 2;
/** Lücke zwischen nebeneinanderliegenden Blöcken in px. */
const GAP_PX = 4;
/** Einzug verschachtelter Blöcke (Aufgaben im Hort) in px – Platz für den Hort-Streifen. */
export const INDENT_PX = 32;

const Z_HORT = 1;
const Z_TOP = 2;
const Z_NESTED = 3;

interface Span {
  block: GridBlock;
  start: number;
  end: number;
  parent: Span | null;
}

/** Greedy-Spaltenzuweisung für eine Gruppe; Blöcke, die sich berühren, teilen sich die Breite. */
function assignLanes(spans: Span[]): Map<Span, { lane: number; lanes: number }> {
  const result = new Map<Span, { lane: number; lanes: number }>();
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);

  const flush = (group: Span[]): void => {
    const laneEnds: number[] = [];
    const assigned: Array<[Span, number]> = [];
    for (const span of group) {
      let lane = laneEnds.findIndex((end) => end <= span.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(span.end);
      } else {
        laneEnds[lane] = span.end;
      }
      assigned.push([span, lane]);
    }
    for (const [span, lane] of assigned) {
      result.set(span, { lane, lanes: laneEnds.length });
    }
  };

  let group: Span[] = [];
  let groupEnd = Number.NEGATIVE_INFINITY;
  for (const span of sorted) {
    if (group.length > 0 && span.start >= groupEnd) {
      flush(group);
      group = [];
      groupEnd = Number.NEGATIVE_INFINITY;
    }
    group.push(span);
    groupEnd = Math.max(groupEnd, span.end);
  }
  if (group.length > 0) flush(group);
  return result;
}

function horizontal(lane: number, lanes: number, insetLeftPx: number): Pick<Placement, 'left' | 'width'> {
  return {
    left: `calc(${insetLeftPx}px + (100% - ${insetLeftPx}px) * ${lane} / ${lanes} + ${EDGE_PX}px)`,
    width: `calc((100% - ${insetLeftPx}px) / ${lanes} - ${GAP_PX}px)`,
  };
}

/** Höhe des Tagesrasters in px. */
export function bodyHeightPx(dayStartMin: number, dayEndMin: number, pxPerHour: number): number {
  return Math.max(0, dayEndMin - dayStartMin) / 60 * pxPerHour;
}

/**
 * Ordnet die Blöcke eines Tages an.
 * - Hort-Blöcke (kind 'hort') liegen als Hintergrund über volle Breite (z 1).
 * - Übrige Blöcke ohne Elternteil teilen sich bei Überlappung die Breite (z 2).
 * - Blöcke mit parentId (Elternteil am selben Tag, selbst nicht verschachtelt) liegen
 *   eingerückt im Elternblock und teilen sich dort die Breite (z 3).
 */
export function layoutDay(
  blocks: readonly GridBlock[],
  dayStartMin: number,
  dayEndMin: number,
  pxPerHour: number,
): PlacedBlock[] {
  const spans: Span[] = [];
  for (const block of blocks) {
    const start = Math.max(block.startMin, dayStartMin);
    const end = Math.min(block.endMin, dayEndMin);
    if (end <= start) continue;
    spans.push({ block, start, end, parent: null });
  }

  const byId = new Map<string, Span>();
  for (const span of spans) {
    if (!byId.has(span.block.id)) byId.set(span.block.id, span);
  }

  for (const span of spans) {
    const parentId = span.block.parentId;
    if (!parentId) continue;
    const parent = byId.get(parentId);
    if (!parent || parent === span) continue;
    // Verschachtelung nur eine Ebene tief: hat das Elternteil selbst ein Elternteil, bleibt der Block oben.
    if (parent.block.parentId && byId.get(parent.block.parentId)) continue;
    span.parent = parent;
  }

  const horts: Span[] = [];
  const others: Span[] = [];
  const childrenByParent = new Map<Span, Span[]>();
  for (const span of spans) {
    if (span.parent) {
      const list = childrenByParent.get(span.parent) ?? [];
      list.push(span);
      childrenByParent.set(span.parent, list);
    } else if (span.block.kind === 'hort') {
      horts.push(span);
    } else {
      others.push(span);
    }
  }

  const placed: PlacedBlock[] = [];
  const emit = (span: Span, lane: number, lanes: number, insetLeftPx: number, zIndex: number): void => {
    placed.push({
      block: span.block,
      placement: {
        top: (span.start - dayStartMin) / 60 * pxPerHour,
        height: (span.end - span.start) / 60 * pxPerHour,
        zIndex,
        ...horizontal(lane, lanes, insetLeftPx),
      },
    });
  };

  for (const [group, zIndex] of [[horts, Z_HORT], [others, Z_TOP]] as const) {
    const lanes = assignLanes(group);
    for (const span of group) {
      const slot = lanes.get(span);
      if (slot) emit(span, slot.lane, slot.lanes, 0, zIndex);
    }
  }

  for (const kids of childrenByParent.values()) {
    const lanes = assignLanes(kids);
    for (const span of kids) {
      const slot = lanes.get(span);
      if (slot) emit(span, slot.lane, slot.lanes, INDENT_PX, Z_NESTED);
    }
  }

  return placed;
}
