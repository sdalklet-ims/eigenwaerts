// Zustand des Wochenkalenders ausserhalb von React (testbar mit fake-indexeddb).
// Jede Aenderung wird sofort gespeichert (kein Speichern-Button) und landet als
// Planungsschritt im UndoStack. Rueckgaengig/Wiederholen schreiben ebenfalls sofort.
// Der Verlauf lebt nur im Arbeitsspeicher (nach Neuladen beginnt er leer).

import type { Id, IsoDate } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { DEFAULT_DAY_BOUNDS, UndoStack, mondayOf, type Clock, type DayBounds, type IdFactory } from '../logic';
import { addDaysIso } from '../components/format';
import { loadDayBounds, loadWeekData, persistChanges } from './persistence';
import {
  planCreate,
  planRemove,
  planUpdate,
  previewPlacement,
  type CalendarSnapshot,
  type CreateDraft,
  type Plan,
  type PlanContext,
  type SeriesScope,
  type UpdateRequest,
} from './planner';
import { buildWeekView, emptyWeekData, type PlanStep, type WeekData, type WeekView } from './weekData';

interface HistoryEntry {
  step: PlanStep | null;
}

export interface CalendarState {
  status: 'loading' | 'ready' | 'error';
  monday: IsoDate;
  todayMonday: IsoDate;
  bounds: DayBounds;
  data: WeekData;
  view: WeekView;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
}

export interface ControllerOptions {
  clock: Clock;
  makeId: IdFactory;
  /** Heutiges Datum (lokal) als JJJJ-MM-TT. */
  today: () => IsoDate;
}

/** Lokales Datum als JJJJ-MM-TT (nicht UTC, damit „heute“ abends stimmt). */
export function localIsoDate(date: Date = new Date()): IsoDate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class CalendarController {
  private history = UndoStack.create<HistoryEntry>({ step: null });
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  private state: CalendarState;
  private started = false;

  constructor(
    private readonly db: EigenwaertsDatabase,
    private readonly options: ControllerOptions,
  ) {
    const monday = mondayOf(options.today()) ?? options.today();
    const data = emptyWeekData(monday);
    this.state = {
      status: 'loading',
      monday,
      todayMonday: monday,
      bounds: DEFAULT_DAY_BOUNDS,
      data,
      view: buildWeekView(data),
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): CalendarState => this.state;

  private set(patch: Partial<CalendarState>): void {
    const h = this.history;
    const redoEntry = h.canRedo ? h.redo().present : null;
    this.state = {
      ...this.state,
      ...patch,
      canUndo: h.canUndo,
      canRedo: h.canRedo,
      undoLabel: h.present.step?.label ?? null,
      redoLabel: redoEntry?.step?.label ?? null,
    };
    for (const l of this.listeners) l();
  }

  /** Reiht Arbeit ein, damit Speichern und Laden nie durcheinander laufen. */
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Einmalig: Einstellungen und aktuelle Woche laden (mehrfacher Aufruf ist harmlos). */
  init(): Promise<void> {
    if (this.started) return this.queue.then(() => undefined);
    this.started = true;
    return this.enqueue(async () => {
      try {
        const bounds = await loadDayBounds(this.db);
        this.set({ bounds });
        await this.reload();
      } catch {
        this.set({ status: 'error' });
      }
    });
  }

  private async reload(monday: IsoDate = this.state.monday): Promise<void> {
    const data = await loadWeekData(this.db, monday);
    if (monday !== this.state.monday) return; // inzwischen andere Woche gewaehlt
    this.set({ status: 'ready', data, view: buildWeekView(data) });
  }

  goToWeek(dateInWeek: IsoDate): Promise<void> {
    const monday = mondayOf(dateInWeek);
    if (!monday) return Promise.resolve();
    const data = emptyWeekData(monday);
    this.set({ monday, status: 'loading', data, view: buildWeekView(data) });
    return this.enqueue(() => this.reload(monday).catch(() => this.set({ status: 'error' })));
  }

  nextWeek(): Promise<void> {
    return this.goToWeek(addDaysIso(this.state.monday, 7) ?? this.state.monday);
  }

  prevWeek(): Promise<void> {
    return this.goToWeek(addDaysIso(this.state.monday, -7) ?? this.state.monday);
  }

  thisWeek(): Promise<void> {
    const monday = mondayOf(this.options.today()) ?? this.state.monday;
    this.set({ todayMonday: monday });
    return this.goToWeek(monday);
  }

  private get snapshot(): CalendarSnapshot {
    return { data: this.state.data, view: this.state.view };
  }

  private context(): PlanContext {
    return { clock: this.options.clock, makeId: this.options.makeId, bounds: this.state.bounds };
  }

  planUpdate(req: UpdateRequest): Plan {
    return planUpdate(this.snapshot, req, this.context());
  }

  planCreate(draft: CreateDraft, fallbackTitle: string): Plan {
    return planCreate(this.snapshot, draft, this.context(), fallbackTitle);
  }

  planRemove(id: Id, scope?: SeriesScope): Plan {
    return planRemove(this.snapshot, id, scope, this.context());
  }

  /** Pruefung waehrend des Ziehens; erzeugt keine echten IDs. */
  preview(id: Id, date: IsoDate, startTime: string, endTime: string) {
    return previewPlacement(this.snapshot, id, date, startTime, endTime, {
      ...this.context(),
      makeId: (prefix) => `${prefix}:vorschau`,
    });
  }

  /** Speichert einen geprueften Schritt sofort. false, wenn das Speichern scheiterte. */
  commit(step: PlanStep): Promise<boolean> {
    return this.enqueue(async () => {
      try {
        await persistChanges(this.db, step.changes, 'forward');
      } catch {
        return false;
      }
      this.history = this.history.push({ step });
      await this.reload();
      return true;
    });
  }

  /** Macht den letzten Schritt rueckgaengig; liefert dessen Beschreibung. */
  undo(): Promise<string | null> {
    return this.enqueue(async () => {
      const step = this.history.present.step;
      if (!this.history.canUndo || !step) return null;
      try {
        await persistChanges(this.db, step.changes, 'backward');
      } catch {
        return null;
      }
      this.history = this.history.undo();
      await this.reload();
      return step.label;
    });
  }

  redo(): Promise<string | null> {
    return this.enqueue(async () => {
      if (!this.history.canRedo) return null;
      const next = this.history.redo();
      const step = next.present.step;
      if (!step) return null;
      try {
        await persistChanges(this.db, step.changes, 'forward');
      } catch {
        return null;
      }
      this.history = next;
      await this.reload();
      return step.label;
    });
  }
}
