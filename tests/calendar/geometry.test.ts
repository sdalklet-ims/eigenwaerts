import { describe, expect, it } from 'vitest';
import {
  HANDLE_HIT_PX,
  columnAt,
  handleHitArea,
  minuteAt,
  moveTarget,
  resizeTarget,
} from '../../src/features/calendar/interaction/geometry';
import { DEFAULT_DAY_BOUNDS } from '../../src/features/calendar/logic';

const B = DEFAULT_DAY_BOUNDS; // 07:00–20:00
const PX = 80; // px pro Stunde → 20 px = 15 Min

describe('Zieh-Geometrie', () => {
  const cols = [0, 1, 2, 3, 4].map((i) => ({ dayIndex: i, left: 100 + i * 200, right: 300 + i * 200, top: 50 }));

  it('findet die Spalte unter dem Finger, außerhalb die nächste', () => {
    expect(columnAt(150, cols)?.dayIndex).toBe(0);
    expect(columnAt(750, cols)?.dayIndex).toBe(3);
    expect(columnAt(20, cols)?.dayIndex).toBe(0);
    expect(columnAt(5000, cols)?.dayIndex).toBe(4);
    expect(columnAt(10, [])).toBeNull();
  });

  it('rechnet Bildschirmhöhe in Minuten um', () => {
    expect(minuteAt(50, cols[0]!, PX, B)).toBe(420);
    expect(minuteAt(50 + 80 * 7, cols[0]!, PX, B)).toBe(14 * 60);
  });

  it('verschiebt in 15-Min-Schritten und behält die Dauer', () => {
    const origin = { start: 14 * 60, end: 14 * 60 + 30 };
    // Finger 15 Min unter Blockbeginn angefasst, um 8 Min bewegt → bleibt
    expect(moveTarget(origin, 15, 14 * 60 + 15 + 7, B)).toEqual(origin);
    // um 8 Min → erster Schritt
    expect(moveTarget(origin, 15, 14 * 60 + 15 + 8, B)).toEqual({ start: 855, end: 885 });
    expect(moveTarget(origin, 15, 15 * 60 + 15, B)).toEqual({ start: 900, end: 930 });
  });

  it('bleibt innerhalb des Tages', () => {
    const origin = { start: 19 * 60, end: 19 * 60 + 45 };
    expect(moveTarget(origin, 0, 23 * 60, B)).toEqual({ start: 19 * 60 + 15, end: 20 * 60 });
    expect(moveTarget(origin, 0, 3 * 60, B)).toEqual({ start: 420, end: 465 });
  });

  it('Größenänderung: Fang 15 Min, Mindestdauer 15 Min, Gegenkante fest', () => {
    const origin = { start: 14 * 60, end: 14 * 60 + 30 };
    expect(resizeTarget(origin, 'end', 15 * 60 + 2, B)).toEqual({ start: 840, end: 900 });
    expect(resizeTarget(origin, 'end', 13 * 60, B)).toEqual({ start: 840, end: 855 });
    expect(resizeTarget(origin, 'start', 13 * 60 + 50, B)).toEqual({ start: 825, end: 870 });
    expect(resizeTarget(origin, 'start', 16 * 60, B)).toEqual({ start: 855, end: 870 });
    expect(resizeTarget(origin, 'end', 22 * 60, B)).toEqual({ start: 840, end: 1200 });
  });

  it('Griffe haben immer mindestens 44 px Trefferfläche, bei kurzen Blöcken außerhalb', () => {
    expect(handleHitArea(20)).toEqual({ inward: 0, outward: HANDLE_HIT_PX });
    expect(handleHitArea(40).inward).toBe(0);
    const tall = handleHitArea(120);
    expect(tall.inward + tall.outward).toBe(HANDLE_HIT_PX);
    expect(HANDLE_HIT_PX).toBeGreaterThanOrEqual(44);
  });
});
