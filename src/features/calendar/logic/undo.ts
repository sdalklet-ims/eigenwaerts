// Rueckgaengig/Wiederholen als unveraenderliche Datenstruktur.
// Jede Operation liefert einen neuen Stapel; der alte bleibt gueltig (React-State-tauglich).

import type { CalendarEvent, HortContainer, IsoDate } from '../../../types';

export const UNDO_LIMIT = 50;

export class UndoStack<T> {
  private constructor(
    private readonly past: readonly T[],
    /** Aktueller Zustand. */
    readonly present: T,
    private readonly future: readonly T[],
    readonly limit: number,
  ) {}

  /** Neuer Stapel mit Anfangszustand. */
  static create<T>(initial: T, limit: number = UNDO_LIMIT): UndoStack<T> {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit muss >= 1 sein');
    return new UndoStack<T>([], initial, [], limit);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Anzahl moeglicher Rueckgaengig-Schritte. */
  get undoDepth(): number {
    return this.past.length;
  }

  get redoDepth(): number {
    return this.future.length;
  }

  /** Neuer Zustand nach einer Aenderung. Verwirft die Redo-Kette; behaelt hoechstens limit Schritte. */
  push(snapshot: T): UndoStack<T> {
    const past = [...this.past, this.present];
    return new UndoStack(past.slice(Math.max(0, past.length - this.limit)), snapshot, [], this.limit);
  }

  /** Einen Schritt zurueck; ohne Vergangenheit derselbe Stapel. */
  undo(): UndoStack<T> {
    if (!this.canUndo) return this;
    const previous = this.past[this.past.length - 1] as T;
    return new UndoStack(this.past.slice(0, -1), previous, [this.present, ...this.future], this.limit);
  }

  /** Einen Schritt vor; ohne Zukunft derselbe Stapel. */
  redo(): UndoStack<T> {
    if (!this.canRedo) return this;
    const next = this.future[0] as T;
    return new UndoStack([...this.past, this.present], next, this.future.slice(1), this.limit);
  }
}

/** Schnappschuss der Eintraege eines Tages (flache Kopien, unabhaengig vom Original). */
export interface DaySnapshot {
  date: IsoDate;
  events: readonly CalendarEvent[];
  horts: readonly HortContainer[];
}

export function makeDaySnapshot(
  date: IsoDate,
  events: readonly CalendarEvent[],
  horts: readonly HortContainer[],
): DaySnapshot {
  return {
    date,
    events: events.filter((e) => e.date === date).map((e) => ({ ...e })),
    horts: horts.filter((h) => h.date === date).map((h) => ({ ...h })),
  };
}
