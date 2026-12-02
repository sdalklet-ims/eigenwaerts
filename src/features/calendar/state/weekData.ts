// Wochendaten des Kalenders und Aenderungssaetze (rein, ohne Datenbank).
//
// WeekData: was fuer eine angezeigte Woche aus IndexedDB gelesen wird (alle Serien,
// konkrete Eintraege und Horte der Woche). WeekView: daraus abgeleitete Anzeige mit
// expandierten Serien-Vorkommen und Hort-Zuordnung.
// Change: ein gespeicherter Datensatz vorher/nachher. Ein Planungsschritt (PlanStep)
// besteht aus mehreren Changes und ist damit vollstaendig rueckgaengig zu machen.

import type {
  AssignmentPackage,
  CalendarEvent,
  ExamLearningPackage,
  CollisionClass,
  EventKind,
  HortContainer,
  Id,
  IsoDate,
  RecurringEvent,
  TimeOfDay,
} from '../../../types';
import {
  assignHortContainers,
  expandRecurring,
  occurrenceToHort,
  timeToMinutes,
  weekDates,
  type Clock,
  type HortAssignmentInfo,
  type Placeable,
  type PlacementItem,
} from '../logic';
import type { GridBlock, GridBlockStatus, GridDayIndex } from '../components/types';
import { HOBBY_SYMBOL, symbolFor } from '../components/kinds';

export interface WeekData {
  /** Montag der Woche (JJJJ-MM-TT). */
  monday: IsoDate;
  /** Alle Serien (gelten wochenuebergreifend). */
  series: RecurringEvent[];
  /** Gespeicherte konkrete Eintraege Montag bis Sonntag. */
  events: CalendarEvent[];
  /** Gespeicherte Horte Montag bis Sonntag. */
  horts: HortContainer[];
  /**
   * Phase 5: Startfelder der Klassenarbeiten mit Uhrzeit (Zeitmarken) Montag bis Sonntag.
   * Keine Kalendereintraege: sie werden nur fuer die Pruefung (canPlace) gebraucht.
   */
  marks?: Placeable[];
}

export type StoreKind = 'calendarEvents' | 'hortContainers' | 'recurringEvents' | 'assignmentPackages' | 'examLearningPackages';

export type Change =
  | { store: 'calendarEvents'; id: Id; before: CalendarEvent | null; after: CalendarEvent | null }
  | { store: 'hortContainers'; id: Id; before: HortContainer | null; after: HortContainer | null }
  | { store: 'recurringEvents'; id: Id; before: RecurringEvent | null; after: RecurringEvent | null }
  /**
   * Pakete (Phase 3): Planungsschritte mit Paketen (einplanen, herausnehmen, Schaetzung,
   * Schere) liegen im selben Verlauf. Gespeichert wird feldweise (siehe persistChanges),
   * damit z. B. ein spaeter gesetzter Status beim Rueckgaengig nicht verloren geht.
   */
  | { store: 'assignmentPackages'; id: Id; before: AssignmentPackage | null; after: AssignmentPackage | null }
  /** Lernpakete fuer Klassenarbeiten (Phase 5): gleiches feldweises Schreiben wie assignmentPackages. */
  | { store: 'examLearningPackages'; id: Id; before: ExamLearningPackage | null; after: ExamLearningPackage | null };

/** Ein rueckgaengig machbarer Planungsschritt. */
export interface PlanStep {
  /** Kurze Beschreibung fuer Rueckgaengig/Wiederholen, z. B. „Mathe verschoben“. */
  label: string;
  changes: Change[];
}

export type Direction = 'forward' | 'backward';

export function emptyWeekData(monday: IsoDate): WeekData {
  return { monday, series: [], events: [], horts: [], marks: [] };
}

function weekRange(monday: IsoDate): { from: IsoDate; to: IsoDate } {
  const dates = weekDates(monday);
  return { from: dates[0] ?? monday, to: dates[6] ?? monday };
}

function upsert<T extends { id: Id }>(list: readonly T[], id: Id, value: T | null): T[] {
  const rest = list.filter((x) => x.id !== id);
  return value ? [...rest, value] : rest;
}

/** Wendet Aenderungen auf eine Kopie an. Datensaetze ausserhalb der Woche fallen heraus. */
export function applyChanges(data: WeekData, changes: readonly Change[], direction: Direction): WeekData {
  const ordered = direction === 'forward' ? changes : [...changes].reverse();
  let { series, events, horts } = data;
  for (const c of ordered) {
    switch (c.store) {
      case 'recurringEvents':
        series = upsert(series, c.id, direction === 'forward' ? c.after : c.before);
        break;
      case 'calendarEvents':
        events = upsert(events, c.id, direction === 'forward' ? c.after : c.before);
        break;
      case 'hortContainers':
        horts = upsert(horts, c.id, direction === 'forward' ? c.after : c.before);
        break;
      case 'assignmentPackages':
      case 'examLearningPackages':
        break; // nicht Teil der Wochendaten des Kalenders
    }
  }
  const { from, to } = weekRange(data.monday);
  const inWeek = (d: IsoDate) => d >= from && d <= to;
  return {
    monday: data.monday,
    series,
    events: events.filter((e) => inWeek(e.date)),
    horts: horts.filter((h) => inWeek(h.date)),
    marks: data.marks ?? [],
  };
}

/** Ein Eintrag, wie ihn Raster, Sheets und Planung sehen. */
export interface ViewEntry {
  id: Id;
  type: 'event' | 'hort';
  title: string;
  kind: EventKind;
  collisionClass: CollisionClass;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Gesetzt fuer type 'event' (auch Serien-Vorkommen). */
  event: CalendarEvent | null;
  /** Gesetzt fuer type 'hort' (auch Serien-Vorkommen). */
  hort: HortContainer | null;
  /** Serie, wenn dies ein (nicht gespeichertes) Vorkommen ist. */
  series: RecurringEvent | null;
  /** Datum des Vorkommens in der Serie (nur bei Vorkommen). */
  occurrenceDate: IsoDate | null;
}

export interface WeekView {
  monday: IsoDate;
  /** Montag … Sonntag. */
  dates: IsoDate[];
  /** Alle Eintraege ausser Horten (gespeichert + Vorkommen). */
  events: CalendarEvent[];
  /** Alle Horte (gespeichert + Vorkommen). */
  horts: HortContainer[];
  entries: Map<Id, ViewEntry>;
  /** Lage von Aufgaben/flexiblen Eintraegen zu den Horten. */
  hortInfo: Record<Id, HortAssignmentInfo>;
  /** Zeitmarken der Klassenarbeiten (nur Startfeld, kein Eintrag; siehe exams/logic/calendar). */
  marks: Placeable[];
}

/** Serien expandieren, Hort-Vorkommen als Horte fuehren, Hort-Zuordnung ableiten. */
export function buildWeekView(data: WeekData): WeekView {
  const seriesById = new Map(data.series.map((s) => [s.id, s]));
  const occurrences = expandRecurring(data.series, data.monday, {
    // Herausgeloeste Vorkommen (Termin oder Hort) nie doppelt zeigen.
    concreteEvents: [...data.events, ...data.horts],
  });
  const entries = new Map<Id, ViewEntry>();
  const events: CalendarEvent[] = [];
  const horts: HortContainer[] = [];

  for (const e of data.events) {
    events.push(e);
    entries.set(e.id, eventEntry(e, null, null));
  }
  for (const h of data.horts) {
    horts.push(h);
    entries.set(h.id, hortEntry(h, null, null));
  }
  for (const o of occurrences) {
    const series = o.recurringEventId ? seriesById.get(o.recurringEventId) ?? null : null;
    if (o.collisionClass === 'rahmen' || o.kind === 'hort') {
      const h = occurrenceToHort(o);
      horts.push(h);
      entries.set(h.id, hortEntry(h, series, o.date));
    } else {
      events.push(o);
      entries.set(o.id, eventEntry(o, series, o.date));
    }
  }
  const { info } = assignHortContainers(events, horts);
  return { monday: data.monday, dates: weekDates(data.monday), events, horts, entries, hortInfo: info, marks: data.marks ?? [] };
}

function eventEntry(e: CalendarEvent, series: RecurringEvent | null, occurrenceDate: IsoDate | null): ViewEntry {
  return {
    id: e.id,
    type: 'event',
    title: e.title,
    kind: e.kind,
    collisionClass: e.collisionClass,
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    event: e,
    hort: null,
    series,
    occurrenceDate,
  };
}

function hortEntry(h: HortContainer, series: RecurringEvent | null, occurrenceDate: IsoDate | null): ViewEntry {
  return {
    id: h.id,
    type: 'hort',
    title: h.title,
    kind: 'hort',
    collisionClass: 'rahmen',
    date: h.date,
    startTime: h.startTime,
    endTime: h.endTime,
    event: null,
    hort: h,
    series,
    occurrenceDate,
  };
}

/** Alles, was canPlace als bestehend kennen muss (ohne Zeitmarken der Klassenarbeiten). */
export function placementItems(view: WeekView): PlacementItem[] {
  return [...view.events, ...view.horts];
}

/**
 * Fuer Pakete (Hausaufgaben- und Lernpakete): Kalender plus Zeitmarken der Klassenarbeiten,
 * damit kein Paket den Beginn einer Arbeit ueberdeckt.
 */
export function packagePlacementItems(view: Pick<WeekView, 'events' | 'horts' | 'marks'>): PlacementItem[] {
  return [...view.events, ...view.horts, ...(view.marks ?? [])];
}

/** Index 0 … 4 (Montag … Freitag) oder null fuer Wochenende/andere Woche. */
export function dayIndexOf(view: Pick<WeekView, 'dates'>, date: IsoDate): GridDayIndex | null {
  const i = view.dates.indexOf(date);
  return i >= 0 && i <= 4 ? (i as GridDayIndex) : null;
}

/** Was ein Paket-Eintrag im Raster zeigt (aus dem Paket, nicht aus dem Eintrag). */
export interface PackageBlockInfo {
  packageId: Id;
  title: string;
  /** CSS-Variable der Fachfarbe, z. B. "--color-sage". */
  colorVar: string;
  status: GridBlockStatus;
  animateDone?: boolean;
}

/**
 * Darstellungsbloecke Montag bis Freitag; Aufgaben im Hort bekommen parentId.
 * packageInfo: fuer Eintraege mit packageRef Fachfarbe, Titel und Status des Pakets.
 * Paket-Bloecke haben keine Griffe (Dauer = Schaetzung).
 */
export function toGridBlocks(view: WeekView, packageInfo?: (event: CalendarEvent) => PackageBlockInfo | null): GridBlock[] {
  const blocks: GridBlock[] = [];
  for (const entry of view.entries.values()) {
    const dayIndex = dayIndexOf(view, entry.date);
    if (dayIndex === null) continue;
    const info = view.hortInfo[entry.id];
    const pkg = entry.event?.packageRef && packageInfo ? packageInfo(entry.event) : null;
    blocks.push({
      id: entry.id,
      dayIndex,
      startMin: timeToMinutes(entry.startTime),
      endMin: timeToMinutes(entry.endTime),
      title: entry.title,
      kind: entry.kind,
      ...(symbolFor(entry.kind, entry.collisionClass) === HOBBY_SYMBOL ? { symbol: HOBBY_SYMBOL } : {}),
      parentId: info?.placement === 'inside' ? info.hortId : null,
      ...(pkg
        ? {
            packageId: pkg.packageId,
            title: pkg.title,
            colorVar: pkg.colorVar,
            status: pkg.status,
            resizable: false,
            ...(pkg.animateDone ? { animateDone: true } : {}),
          }
        : {}),
    });
  }
  return blocks.sort((a, b) => a.dayIndex - b.dayIndex || a.startMin - b.startMin || a.id.localeCompare(b.id));
}

function changeKey(c: Pick<Change, 'store' | 'id'>): string {
  return `${c.store}|${c.id}`;
}

/**
 * Ergaenzt einen Schritt um die abgeleitete hortContainerId der gespeicherten Eintraege
 * (nach vollstaendiger Enthaltung). Nichts wird verschoben, nur die Zuordnung aktualisiert.
 */
export function withHortAssignments(data: WeekData, changes: readonly Change[], clock: Clock): Change[] {
  const next = applyChanges(data, changes, 'forward');
  const view = buildWeekView(next);
  const { events } = assignHortContainers(next.events, view.horts, { clock });
  const result = [...changes];
  const index = new Map(result.map((c, i) => [changeKey(c), i]));
  events.forEach((updated, i) => {
    const original = next.events[i];
    if (!original || updated === original) return;
    const key = changeKey({ store: 'calendarEvents', id: updated.id });
    const at = index.get(key);
    if (at !== undefined) {
      const existing = result[at] as Extract<Change, { store: 'calendarEvents' }>;
      result[at] = { ...existing, after: updated };
    } else {
      const before = data.events.find((e) => e.id === updated.id) ?? null;
      result.push({ store: 'calendarEvents', id: updated.id, before, after: updated });
      index.set(key, result.length - 1);
    }
  });
  return result;
}
