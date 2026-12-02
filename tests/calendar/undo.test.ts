import { describe, expect, it } from 'vitest';
import { UNDO_LIMIT, UndoStack, makeDaySnapshot, moveEvent } from '../../src/features/calendar/logic';
import { TUESDAY, WEDNESDAY, ev, fixedClock, hort } from './fixtures';

describe('UndoStack', () => {
  it('push / undo / redo', () => {
    let s = UndoStack.create('a');
    expect(s.canUndo).toBe(false);
    expect(s.canRedo).toBe(false);
    s = s.push('b').push('c');
    expect(s.present).toBe('c');
    s = s.undo();
    expect(s.present).toBe('b');
    expect(s.canRedo).toBe(true);
    s = s.undo();
    expect(s.present).toBe('a');
    expect(s.undo()).toBe(s); // nichts mehr rückgängig zu machen
    s = s.redo().redo();
    expect(s.present).toBe('c');
    expect(s.redo()).toBe(s);
  });

  it('neue Änderung verwirft die Redo-Kette', () => {
    const s = UndoStack.create(1).push(2).push(3).undo().push(4);
    expect(s.present).toBe(4);
    expect(s.canRedo).toBe(false);
    expect(s.undo().present).toBe(2);
  });

  it('ist unveränderlich', () => {
    const a = UndoStack.create('x');
    const b = a.push('y');
    expect(a.present).toBe('x');
    expect(a.canUndo).toBe(false);
    expect(b.present).toBe('y');
  });

  it('begrenzt auf 50 Schritte', () => {
    expect(UNDO_LIMIT).toBe(50);
    let s = UndoStack.create(0);
    for (let i = 1; i <= 80; i++) s = s.push(i);
    expect(s.undoDepth).toBe(50);
    while (s.canUndo) s = s.undo();
    expect(s.present).toBe(30);
    expect(s.redoDepth).toBe(50);
    expect(() => UndoStack.create(0, 0)).toThrow();
  });

  it('macht ein Verschieben über Tages-Schnappschüsse rückgängig', () => {
    const mathe = ev('a', 'aufgabe', '13:00', '13:30');
    const other = ev('b', 'aufgabe', '09:00', '09:30', { date: TUESDAY });
    const horts = [hort('h', '12:30', '16:00')];
    const first = makeDaySnapshot(WEDNESDAY, [mathe, other], horts);
    expect(first.events.map((e) => e.id)).toEqual(['a']);
    expect(first.events[0]).not.toBe(mathe); // Kopie

    const moved = moveEvent(mathe, 30, WEDNESDAY, fixedClock());
    let stack = UndoStack.create(first).push(makeDaySnapshot(WEDNESDAY, [moved], horts));
    expect(stack.present.events[0]?.startTime).toBe('13:30');
    stack = stack.undo();
    expect(stack.present.events[0]).toEqual(mathe);
  });
});
