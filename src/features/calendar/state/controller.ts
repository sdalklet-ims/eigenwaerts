// Zustand des Wochenkalenders ausserhalb von React (testbar mit fake-indexeddb).
// Jede Aenderung wird sofort gespeichert (kein Speichern-Button) und landet als
// Planungsschritt im UndoStack. Rueckgaengig/Wiederholen schreiben ebenfalls sofort.
// Der Verlauf lebt nur im Arbeitsspeicher (nach Neuladen beginnt er leer).

import type { Id, IsoDate } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { DEFAULT_DAY_BOUNDS, UndoStack, mondayOf, type Clock, type DayBounds, type IdFactory } from '../logic';
import { addDaysIso } from '../components/format';
import { DEFAULT_LEARN_MINUTES, StepConflictError, diffPackageSnapshots, loadCalendarSettings, loadWeekData, persistChanges, readPackageSnapshot } from './persistence';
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
  /** Vorgabe fuer neue Lernzeiten in Minuten (Einstellung „Standard-Paketlänge“). */
  learnMinutes: number;
  data: WeekData;
  view: WeekView;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  /** Zaehlt jede gespeicherte Aenderung (auch Paket-Schritte), damit Ansichten neu laden. */
  revision: number;
}

/** Ergebnis von Rueckgaengig/Wiederholen. */
export type HistoryOutcome = { ok: true; label: string } | { ok: false; message: string } | null;

export const HISTORY_CONFLICT_MESSAGE =
  'Das lässt sich nicht mehr rückgängig machen, weil du an dem Paket inzwischen weitergemacht hast. Alles andere bleibt, wie es ist.';

export interface ControllerOptions {
  clock: Clock;
  makeId: IdFactory;
  /** Heutiges Datum (lokal) als JJJJ-MM-TT. */
  today: () => IsoDate;
  /**
   * Nach jeder gespeicherten Aenderung (auch Rueckgaengig/Wiederholen), noch vor dem
   * Neuladen – z. B. Pakete mit dem Kalender abgleichen (syncPackagesWithCalendar).
   */
  afterPersist?: () => Promise<unknown>;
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
      learnMinutes: DEFAULT_LEARN_MINUTES,
      data,
      view: buildWeekView(data),
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
      revision: 0,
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
        this.set(await loadCalendarSettings(this.db));
        await this.reload();
      } catch {
        this.set({ status: 'error' });
      }
    });
  }

  /** Einstellungen (Tageszeiten, Lernzeit-Vorgabe) neu lesen, z. B. nach einer Aenderung unter „Ich“. */
  reloadSettings(): Promise<void> {
    return this.enqueue(async () => {
      try {
        this.set(await loadCalendarSettings(this.db));
      } catch {
        // alte Werte bleiben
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

  /** Abgleich nach dem Speichern; Fehler dabei verhindern nie das Neuladen. */
  private async settle(): Promise<void> {
    try {
      await this.options.afterPersist?.();
    } catch {
      // Abgleich ist ein Sicherheitsnetz; er wird beim naechsten Schritt wiederholt.
    }
    this.set({ revision: this.state.revision + 1 });
    await this.reload();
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
      await this.settle();
      return true;
    });
  }

  /**
   * Paket-Schritt ueber einen Dienst (schedulePackage, cutPackage, …): Vorher/Nachher-
   * Schnappschuss aller Pakete und Kalendereintraege; der Unterschied wird ein normaler
   * Planungsschritt im Verlauf (rueckgaengig zu machen wie jeder Kalenderschritt).
   * history: false = nur speichern und neu laden (z. B. Status, Import).
   */
  record<R>(
    label: string | ((result: R) => string),
    work: () => Promise<R>,
    options: { history?: boolean; isOk?: (result: R) => boolean } = {},
  ): Promise<R> {
    return this.enqueue(async () => {
      const keep = options.history !== false;
      const before = keep ? await readPackageSnapshot(this.db) : null;
      const result = await work();
      const ok = options.isOk ? options.isOk(result) : true;
      if (!ok) return result;
      try {
        await this.options.afterPersist?.();
      } catch {
        // siehe settle()
      }
      if (before) {
        const changes = diffPackageSnapshots(before, await readPackageSnapshot(this.db));
        if (changes.length > 0) {
          const text = typeof label === 'function' ? label(result) : label;
          this.history = this.history.push({ step: { label: text, changes } });
        }
      }
      this.set({ revision: this.state.revision + 1 });
      await this.reload();
      return result;
    });
  }

  /** Arbeit ohne Verlauf (z. B. Wochenplan-Import): reiht ein, gleicht ab, laedt neu. */
  run<R>(work: () => Promise<R>): Promise<R> {
    return this.record('', work, { history: false });
  }

  private async applyHistory(direction: 'backward' | 'forward'): Promise<HistoryOutcome> {
    const next = direction === 'backward' ? this.history.undo() : this.history.redo();
    const step = direction === 'backward' ? this.history.present.step : next.present.step;
    const possible = direction === 'backward' ? this.history.canUndo : this.history.canRedo;
    if (!possible || !step) return null;
    try {
      await persistChanges(this.db, step.changes, direction);
    } catch (error) {
      if (error instanceof StepConflictError) {
        // Der Verlauf passt nicht mehr zu den Paketen: lieber neu beginnen als etwas ueberschreiben.
        this.history = UndoStack.create<HistoryEntry>({ step: null });
        this.set({});
        return { ok: false, message: HISTORY_CONFLICT_MESSAGE };
      }
      return null;
    }
    this.history = next;
    await this.settle();
    return { ok: true, label: step.label };
  }

  /** Macht den letzten Schritt rueckgaengig (mit Begruendung, falls es nicht geht). */
  undoStep(): Promise<HistoryOutcome> {
    return this.enqueue(() => this.applyHistory('backward'));
  }

  redoStep(): Promise<HistoryOutcome> {
    return this.enqueue(() => this.applyHistory('forward'));
  }

  /** Macht den letzten Schritt rueckgaengig; liefert dessen Beschreibung. */
  async undo(): Promise<string | null> {
    const r = await this.undoStep();
    return r?.ok ? r.label : null;
  }

  async redo(): Promise<string | null> {
    const r = await this.redoStep();
    return r?.ok ? r.label : null;
  }
}

const shared = new WeakMap<EigenwaertsDatabase, CalendarController>();

/**
 * Ein Controller pro Datenbank und Seite: Woche, Aufgaben und der Rueckgaengig-Verlauf
 * teilen ihn, damit der Verlauf beim Tab-Wechsel erhalten bleibt.
 */
export function sharedCalendarController(db: EigenwaertsDatabase, create: () => CalendarController): CalendarController {
  let c = shared.get(db);
  if (!c) {
    c = create();
    shared.set(db, c);
  }
  return c;
}
