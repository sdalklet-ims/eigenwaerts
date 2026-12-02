// Ziehen und Groesse aendern mit eigenen Pointer-Events (keine Drag-Bibliothek).
//
// Touch/Stift: Ein Block wird erst nach langem Druecken (LONG_PRESS_MS, Bewegung
// < MOVE_TOLERANCE_PX) aufgenommen. Bewegt sich der Finger vorher, ist es Wischen:
// die Flaeche scrollt normal (touch-action: pan-y). Ist der Block aufgenommen, verhindert
// ein nicht-passiver touchmove-Listener das Scrollen.
// Griffe (touch-action: none) ziehen sofort. Maus: Ziehen ab 4 px Bewegung.
// Antippen bleibt ein normaler Klick (Detail-Sheet); nach einer Geste wird der Klick verschluckt.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { DayBounds, MinuteRange } from '../logic';
import type { PreviewStatus } from '../state/planner';
import { columnAt, minuteAt, moveTarget, resizeTarget, type ColumnBox, type DragMode } from './geometry';

export const LONG_PRESS_MS = 250;
export const MOVE_TOLERANCE_PX = 8;
const MOUSE_START_PX = 4;
const AUTOSCROLL_EDGE_PX = 56;
const AUTOSCROLL_STEP_PX = 10;
const CLICK_SUPPRESS_MS = 600;
const RETURN_MS = 220;

export interface BlockOrigin {
  dayIndex: number;
  startMin: number;
  endMin: number;
}

export interface DragPreview {
  id: string;
  mode: DragMode;
  dayIndex: number;
  startMin: number;
  endMin: number;
  status: PreviewStatus;
  message: string | null;
  /** drag: Finger unten; pending: Rueckfrage laeuft; return: springt zurueck. */
  phase: 'drag' | 'pending' | 'return';
}

export interface GestureCallbacks {
  getOrigin(id: string): BlockOrigin | null;
  evaluate(id: string, dayIndex: number, range: MinuteRange): { status: PreviewStatus; message: string | null };
  /** true = Aenderung uebernommen; false = zurueckspringen. */
  onDrop(preview: DragPreview): Promise<boolean>;
  onReject(message: string | null): void;
  onSelect(id: string): void;
}

interface Gesture {
  pointerId: number;
  pointerType: string;
  id: string;
  mode: DragMode;
  element: Element;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  active: boolean;
  timer: number | null;
  origin: BlockOrigin;
  grabOffsetMin: number;
  preview: DragPreview | null;
}

export interface GridGeometry {
  pxPerHour: number;
  bounds: DayBounds;
}

function columnBoxes(root: HTMLElement): ColumnBox[] {
  return [...root.querySelectorAll<HTMLElement>('[data-day-body]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { dayIndex: Number(el.dataset.dayIndex), left: r.left, right: r.right, top: r.top };
  });
}

export function useGridGestures(
  rootRef: RefObject<HTMLElement | null>,
  geometry: GridGeometry,
  callbacks: GestureCallbacks,
  enabled: boolean,
): { preview: DragPreview | null; consumeClick: () => boolean } {
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const suppressUntil = useRef(0);
  const cb = useRef(callbacks);
  cb.current = callbacks;
  const geo = useRef(geometry);
  geo.current = geometry;
  const autoScroll = useRef<number | null>(null);

  const consumeClick = useCallback(() => performance.now() < suppressUntil.current, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled) return;
    const scroller = root.querySelector<HTMLElement>('.cal__scroll');

    const stopAutoScroll = () => {
      if (autoScroll.current !== null) cancelAnimationFrame(autoScroll.current);
      autoScroll.current = null;
    };

    const clear = () => {
      const g = gestureRef.current;
      if (g?.timer != null) window.clearTimeout(g.timer);
      gestureRef.current = null;
      stopAutoScroll();
      root.classList.remove('is-dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const update = () => {
      const g = gestureRef.current;
      if (!g || !g.active) return;
      const cols = columnBoxes(root);
      const { pxPerHour, bounds } = geo.current;
      const origin: MinuteRange = { start: g.origin.startMin, end: g.origin.endMin };
      let dayIndex = g.origin.dayIndex;
      let range: MinuteRange;
      if (g.mode === 'move') {
        const col = columnAt(g.lastX, cols);
        if (!col) return;
        dayIndex = col.dayIndex;
        range = moveTarget(origin, g.grabOffsetMin, minuteAt(g.lastY, col, pxPerHour, bounds), bounds);
      } else {
        const col = cols.find((c) => c.dayIndex === g.origin.dayIndex);
        if (!col) return;
        range = resizeTarget(origin, g.mode === 'resize-start' ? 'start' : 'end', minuteAt(g.lastY, col, pxPerHour, bounds), bounds);
      }
      const prev = g.preview;
      if (prev && prev.dayIndex === dayIndex && prev.startMin === range.start && prev.endMin === range.end) return;
      const check = cb.current.evaluate(g.id, dayIndex, range);
      g.preview = { id: g.id, mode: g.mode, dayIndex, startMin: range.start, endMin: range.end, ...check, phase: 'drag' };
      setPreview(g.preview);
    };

    const runAutoScroll = () => {
      autoScroll.current = null;
      const g = gestureRef.current;
      if (!g || !g.active || !scroller) return;
      const r = scroller.getBoundingClientRect();
      let dy = 0;
      if (g.lastY < r.top + AUTOSCROLL_EDGE_PX) dy = -AUTOSCROLL_STEP_PX;
      else if (g.lastY > r.bottom - AUTOSCROLL_EDGE_PX) dy = AUTOSCROLL_STEP_PX;
      if (dy === 0) return;
      const before = scroller.scrollTop;
      scroller.scrollTop = before + dy;
      if (scroller.scrollTop !== before) update();
      autoScroll.current = requestAnimationFrame(runAutoScroll);
    };

    const activate = () => {
      const g = gestureRef.current;
      if (!g || g.active) return;
      g.active = true;
      g.timer = null;
      try {
        g.element.setPointerCapture(g.pointerId);
      } catch {
        // Zeiger bereits losgelassen
      }
      root.classList.add('is-dragging');
      g.preview = { id: g.id, mode: g.mode, dayIndex: g.origin.dayIndex, startMin: g.origin.startMin, endMin: g.origin.endMin, status: 'ok', message: null, phase: 'drag' };
      setPreview(g.preview);
      update();
    };

    const finishReturn = (message: string | null, reject: boolean) => {
      setPreview((p) => (p ? { ...p, phase: 'return' } : p));
      if (reject) cb.current.onReject(message);
      window.setTimeout(() => setPreview((p) => (p?.phase === 'return' ? null : p)), RETURN_MS);
    };

    const drop = async (g: Gesture) => {
      const p = g.preview;
      suppressUntil.current = performance.now() + CLICK_SUPPRESS_MS;
      const unchanged = !p || (p.dayIndex === g.origin.dayIndex && p.startMin === g.origin.startMin && p.endMin === g.origin.endMin);
      if (unchanged) {
        setPreview(null);
        cb.current.onSelect(g.id);
        return;
      }
      if (p.status === 'reject') {
        finishReturn(p.message, true);
        return;
      }
      const pending: DragPreview = { ...p, phase: 'pending' };
      setPreview(pending);
      let ok = false;
      try {
        ok = await cb.current.onDrop(pending);
      } catch {
        ok = false;
      }
      if (ok) {
        setPreview(null);
        cb.current.onSelect(p.id);
      } else {
        finishReturn(null, false);
      }
    };

    function onMove(e: PointerEvent) {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.pointerId) return;
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      if (!g.active) {
        const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
        if (g.pointerType === 'mouse') {
          if (dist > MOUSE_START_PX) activate();
        } else if (dist > MOVE_TOLERANCE_PX) {
          clear(); // Wischen: der Browser scrollt
        }
        return;
      }
      update();
      if (autoScroll.current === null) autoScroll.current = requestAnimationFrame(runAutoScroll);
    }

    function onUp(e: PointerEvent) {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.pointerId) return;
      const wasActive = g.active;
      clear();
      if (wasActive) void drop(g);
    }

    function onCancel(e: PointerEvent) {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.pointerId) return;
      const wasActive = g.active;
      clear();
      if (wasActive) finishReturn(null, false);
    }

    const onDown = (e: PointerEvent) => {
      if (gestureRef.current) return; // zweiter Finger: ignorieren
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as Element | null;
      const handle = target?.closest<HTMLElement>('[data-resize-handle]');
      const block = handle ?? target?.closest<HTMLElement>('[data-block-id]');
      const id = block?.dataset.blockId;
      if (!block || !id) return;
      const origin = cb.current.getOrigin(id);
      if (!origin) return;
      const mode: DragMode = handle ? (handle.dataset.resizeHandle === 'start' ? 'resize-start' : 'resize-end') : 'move';
      const cols = columnBoxes(root);
      const col = cols.find((c) => c.dayIndex === origin.dayIndex);
      const { pxPerHour, bounds } = geo.current;
      const grabOffsetMin = col ? minuteAt(e.clientY, col, pxPerHour, bounds) - origin.startMin : 0;
      gestureRef.current = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        id,
        mode,
        element: block,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        active: false,
        timer: null,
        origin,
        grabOffsetMin,
        preview: null,
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      if (handle) {
        e.preventDefault();
        activate();
      } else if (e.pointerType !== 'mouse') {
        gestureRef.current.timer = window.setTimeout(activate, LONG_PRESS_MS);
      }
    };

    // Nicht passiv: nur so laesst sich das Scrollen waehrend des Ziehens unterbinden.
    const onTouchMove = (e: TouchEvent) => {
      if (gestureRef.current?.active && e.cancelable) e.preventDefault();
    };
    const onContextMenu = (e: Event) => {
      if ((e.target as Element | null)?.closest('[data-block-id]')) e.preventDefault();
    };

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('contextmenu', onContextMenu);
    return () => {
      clear();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('contextmenu', onContextMenu);
    };
  }, [rootRef, enabled]);

  return { preview, consumeClick };
}
