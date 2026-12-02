// Planungsschritte: pruefen (canPlace / resizeOrMoveHort) und als rueckgaengig machbaren
// Aenderungssatz beschreiben. Rein – gespeichert wird erst im Controller.
// Grundsatz: nichts wird automatisch umgeplant; verdraengte Aufgaben werden nur gemeldet.

import {
  DEFAULT_COLLISION_CLASS,
  SCHEMA_VERSIONS,
  type CalendarEvent,
  type CollisionClass,
  type EventKind,
  type HortContainer,
  type Id,
  type IsoDate,
  type RecurringEvent,
  type TimeOfDay,
  type Weekday,
} from '../../../types';
import {
  canPlace,
  displacedMessage,
  expandRecurring,
  materializeOccurrence,
  occurrenceId,
  occurrenceToHort,
  rangeContains,
  rangeOf,
  resizeOrMoveHort,
  weekdayOf,
  type Clock,
  type DayBounds,
  type HortChange,
  type IdFactory,
  type PlacementItem,
  type PlacementResult,
} from '../logic';
import { checkExamMarks } from './examMarks';
import { placementItems, withHortAssignments, type Change, type PlanStep, type ViewEntry, type WeekData, type WeekView } from './weekData';

export interface PlanContext {
  clock: Clock;
  makeId: IdFactory;
  bounds: DayBounds;
}

export interface CalendarSnapshot {
  data: WeekData;
  view: WeekView;
}

/** Nur dieses Vorkommen oder die ganze Serie. */
export type SeriesScope = 'one' | 'all';

export interface Displaced {
  ids: Id[];
  change: HortChange;
  message: string | null;
}

export type Plan =
  | { status: 'rejected'; message: string; conflictWithIds: Id[] }
  | { status: 'needsScope' }
  | { status: 'unchanged' }
  | {
      status: 'ready';
      step: PlanStep;
      /** Rueckfrage noetig (geplante Freizeit wuerde ueberdeckt). */
      confirmation: { message: string; withIds: Id[] } | null;
      /** Aufgaben, die nach einer Hort-Aenderung nicht mehr im Hort liegen (bleiben erhalten). */
      displaced: Displaced | null;
      /** ID des Eintrags nach dem Schritt (aendert sich beim Herausloesen eines Vorkommens). */
      resultId: Id | null;
    };

export interface UpdateRequest {
  id: Id;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  title?: string;
  scope?: SeriesScope;
}

const rejected = (message: string, conflictWithIds: Id[] = []): Plan => ({ status: 'rejected', message, conflictWithIds });

function cleanTitle(title: string | undefined, fallback: string): string {
  const t = title?.trim() ?? '';
  return t === '' ? fallback : t;
}

function named(title: string): string {
  return `„${title}“`;
}

function stepLabel(entry: Pick<ViewEntry, 'title'>, req: UpdateRequest, before: Pick<ViewEntry, 'date' | 'startTime' | 'endTime' | 'title'>): string {
  const t = named(cleanTitle(req.title, entry.title));
  if (req.title !== undefined && cleanTitle(req.title, entry.title) !== before.title) return `${t} umbenannt`;
  const oldDur = rangeOf(before);
  const newDur = rangeOf(req);
  if (req.date === before.date && oldDur.end - oldDur.start !== newDur.end - newDur.start) return `Dauer von ${t} geändert`;
  return `${t} verschoben`;
}

/** Fuehrt Pruefergebnisse mehrerer Vorkommen zusammen: erste Ablehnung gewinnt. */
function mergePlacement(results: PlacementResult[]): PlacementResult {
  const rejectedResult = results.find((r) => !r.ok);
  if (rejectedResult) return rejectedResult;
  const confirms = results.filter((r): r is Extract<PlacementResult, { needsConfirmation: true }> => r.ok && r.needsConfirmation);
  if (confirms.length === 0) return { ok: true, needsConfirmation: false };
  const first = confirms[0]!;
  return {
    ...first,
    overlapsFlexibleIds: confirms.flatMap((c) => c.overlapsFlexibleIds),
    confirmWithIds: confirms.flatMap((c) => c.confirmWithIds),
  };
}

function confirmationOf(result: PlacementResult): { message: string; withIds: Id[] } | null {
  return result.ok && result.needsConfirmation ? { message: result.message, withIds: result.confirmWithIds } : null;
}

/** Aufgaben, die zum Hort gehoeren (Zuordnung oder vollstaendige Enthaltung). */
function tasksOfHort(hort: HortContainer, events: readonly CalendarEvent[]): CalendarEvent[] {
  const r = rangeOf(hort);
  return events.filter(
    (t) => t.date === hort.date && t.collisionClass === 'aufgabe' && (t.hortContainerId === hort.id || rangeContains(r, rangeOf(t))),
  );
}

function hortFromEvent(event: CalendarEvent, id: Id): HortContainer {
  return { ...occurrenceToHort(event), id, schemaVersion: SCHEMA_VERSIONS.hortContainer };
}

function seriesOccurrenceIds(view: WeekView, seriesId: Id): Set<Id> {
  const ids = new Set<Id>();
  for (const e of view.entries.values()) if (e.series?.id === seriesId) ids.add(e.id);
  return ids;
}

function ready(
  snapshot: CalendarSnapshot,
  ctx: PlanContext,
  label: string,
  changes: Change[],
  extra: { confirmation?: { message: string; withIds: Id[] } | null; displaced?: Displaced | null; resultId: Id | null },
): Plan {
  return {
    status: 'ready',
    step: { label, changes: withHortAssignments(snapshot.data, changes, ctx.clock) },
    confirmation: extra.confirmation ?? null,
    displaced: extra.displaced && extra.displaced.ids.length > 0 ? extra.displaced : null,
    resultId: extra.resultId,
  };
}

/**
 * Verschieben, Groesse aendern oder umbenennen eines Eintrags.
 * Bei Serien-Vorkommen ohne scope: { status: 'needsScope' } – erst nachfragen.
 */
export function planUpdate(snapshot: CalendarSnapshot, req: UpdateRequest, ctx: PlanContext): Plan {
  const { view } = snapshot;
  const entry = view.entries.get(req.id);
  if (!entry) return rejected('Diesen Eintrag gibt es nicht mehr.');
  const title = cleanTitle(req.title, entry.title);
  if (
    req.date === entry.date &&
    req.startTime === entry.startTime &&
    req.endTime === entry.endTime &&
    title === entry.title
  ) {
    return { status: 'unchanged' };
  }
  const label = stepLabel(entry, req, entry);
  if (entry.series && entry.occurrenceDate) {
    if (!req.scope) return { status: 'needsScope' };
    if (req.scope === 'all') return planSeriesUpdate(snapshot, entry, entry.series, { ...req, title }, ctx, label);
  }
  const items = placementItems(view);

  if (entry.type === 'hort' && entry.hort) {
    const oldHort = entry.hort;
    const res = resizeOrMoveHort(oldHort, req.startTime, req.endTime, view.events, { clock: ctx.clock, dayBounds: ctx.bounds });
    if (!res.ok) return rejected(res.message);
    const candidate: HortContainer = { ...oldHort, date: req.date, startTime: req.startTime, endTime: req.endTime };
    const place = canPlace(candidate, items, ctx.bounds); // Hort darf Zeitmarken enthalten
    if (!place.ok) return rejected(place.message, place.conflictWithIds);
    const displacedIds =
      req.date === oldHort.date ? res.displacedEventIds : tasksOfHort(oldHort, view.events).map((t) => t.id);
    const change: HortChange = req.date === oldHort.date ? res.change : 'moved';
    const displaced: Displaced = { ids: displacedIds, change, message: displacedMessage(displacedIds.length) };
    const hortLabel = req.date === oldHort.date && change !== 'moved' ? `Hortzeit geändert` : `Hort verschoben`;

    if (entry.series && entry.occurrenceDate) {
      const m = materializeOccurrence(entry.series, entry.occurrenceDate, {
        clock: ctx.clock,
        makeId: ctx.makeId,
        changes: { date: req.date, startTime: req.startTime, endTime: req.endTime, title },
      });
      if (!m.ok) return rejected('Dieser Termin ist hier nicht mehr eingetragen.');
      const hort = hortFromEvent(m.event, ctx.makeId('hort'));
      return ready(snapshot, ctx, hortLabel, [
        { store: 'recurringEvents', id: m.series.id, before: entry.series, after: m.series },
        { store: 'hortContainers', id: hort.id, before: null, after: hort },
      ], { displaced, resultId: hort.id });
    }
    const updated: HortContainer = { ...candidate, title, updatedAt: ctx.clock() };
    return ready(snapshot, ctx, hortLabel, [{ store: 'hortContainers', id: updated.id, before: oldHort, after: updated }], {
      displaced,
      resultId: updated.id,
    });
  }

  const event = entry.event;
  if (!event) return rejected('Diesen Eintrag gibt es nicht mehr.');
  const candidate: CalendarEvent = { ...event, date: req.date, startTime: req.startTime, endTime: req.endTime, title };
  const place = checkExamMarks(canPlace(candidate, items, ctx.bounds), candidate, event.kind, event.collisionClass, view.marks);
  if (!place.ok) return rejected(place.message, place.conflictWithIds);

  if (entry.series && entry.occurrenceDate) {
    const m = materializeOccurrence(entry.series, entry.occurrenceDate, {
      clock: ctx.clock,
      makeId: ctx.makeId,
      changes: { date: req.date, startTime: req.startTime, endTime: req.endTime, title },
    });
    if (!m.ok) return rejected('Dieser Termin ist hier nicht mehr eingetragen.');
    return ready(snapshot, ctx, label, [
      { store: 'recurringEvents', id: m.series.id, before: entry.series, after: m.series },
      { store: 'calendarEvents', id: m.event.id, before: null, after: m.event },
    ], { confirmation: confirmationOf(place), resultId: m.event.id });
  }
  const updated: CalendarEvent = { ...candidate, updatedAt: ctx.clock() };
  return ready(snapshot, ctx, label, [{ store: 'calendarEvents', id: updated.id, before: event, after: updated }], {
    confirmation: confirmationOf(place),
    resultId: updated.id,
  });
}

/** „Alle Termine“: Serie aendern. Geprueft werden die Vorkommen der angezeigten Woche. */
function planSeriesUpdate(
  snapshot: CalendarSnapshot,
  entry: ViewEntry,
  series: RecurringEvent,
  req: UpdateRequest & { title: string },
  ctx: PlanContext,
  label: string,
): Plan {
  const { view } = snapshot;
  const oldWd = weekdayOf(entry.occurrenceDate ?? entry.date);
  const newWd = weekdayOf(req.date);
  if (oldWd === null || newWd === null) return rejected('Dieser Tag passt nicht ganz.');
  const weekdays = [...new Set(series.weekdays.map((w) => (w === oldWd ? newWd : w)))].sort((a, b) => a - b) as Weekday[];
  const next: RecurringEvent = {
    ...series,
    weekdays,
    startTime: req.startTime,
    endTime: req.endTime,
    title: req.title,
    updatedAt: ctx.clock(),
  };
  const own = seriesOccurrenceIds(view, series.id);
  const others = placementItems(view).filter((i) => !own.has(i.id));
  const occurrences = expandRecurring([next], view.monday, { concreteEvents: [...snapshot.data.events, ...snapshot.data.horts] });
  const isHort = series.kind === 'hort' || series.collisionClass === 'rahmen';
  const candidates: PlacementItem[] = occurrences.map((o) => (isHort ? occurrenceToHort(o) : o));
  const place = mergePlacement(
    candidates.map((c) => checkExamMarks(canPlace(c, others, ctx.bounds), c, series.kind, series.collisionClass, view.marks)),
  );
  if (!place.ok) return rejected(place.message, place.conflictWithIds);

  let displaced: Displaced | null = null;
  if (isHort) {
    const ids: Id[] = [];
    let change: HortChange = 'unchanged';
    for (const oldHort of view.horts.filter((h) => own.has(h.id))) {
      const newOcc = candidates.find((c) => c.date === oldHort.date);
      if (!newOcc) {
        ids.push(...tasksOfHort(oldHort, view.events).map((t) => t.id));
        change = 'moved';
        continue;
      }
      const res = resizeOrMoveHort(oldHort, newOcc.startTime, newOcc.endTime, view.events, {
        clock: ctx.clock,
        dayBounds: ctx.bounds,
      });
      if (!res.ok) return rejected(res.message);
      ids.push(...res.displacedEventIds);
      if (res.change !== 'unchanged') change = res.change;
    }
    displaced = { ids, change, message: displacedMessage(ids.length) };
  }
  return ready(snapshot, ctx, `${label} (jede Woche)`, [{ store: 'recurringEvents', id: series.id, before: series, after: next }], {
    confirmation: confirmationOf(place),
    displaced,
    resultId: occurrenceId(series.id, req.date),
  });
}

export interface CreateDraft {
  title: string;
  kind: EventKind;
  /** Ohne Angabe: Standardklasse der Art. */
  collisionClass?: CollisionClass;
  date: IsoDate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Jede Woche an diesem Wochentag wiederholen. */
  repeat: boolean;
}

/** Neuer Eintrag (einmalig, als Serie oder als Hort). */
export function planCreate(snapshot: CalendarSnapshot, draft: CreateDraft, ctx: PlanContext, fallbackTitle: string): Plan {
  const { view } = snapshot;
  const title = cleanTitle(draft.title, fallbackTitle);
  const isHort = draft.kind === 'hort';
  const collisionClass: CollisionClass = isHort ? 'rahmen' : draft.collisionClass ?? DEFAULT_COLLISION_CLASS[draft.kind];
  const now = ctx.clock();
  const items = placementItems(view);
  const base = { schemaVersion: 0, createdAt: now, updatedAt: now };

  if (draft.repeat) {
    const wd = weekdayOf(draft.date);
    if (wd === null) return rejected('Dieser Tag passt nicht ganz.');
    const series: RecurringEvent = {
      ...base,
      schemaVersion: SCHEMA_VERSIONS.recurringEvent,
      id: ctx.makeId('serie'),
      title,
      kind: draft.kind,
      collisionClass,
      weekdays: [wd],
      startTime: draft.startTime,
      endTime: draft.endTime,
      validFrom: draft.date,
      validUntil: null,
      exceptionDates: [],
      active: true,
    };
    const candidate: PlacementItem = {
      id: occurrenceId(series.id, draft.date),
      date: draft.date,
      startTime: draft.startTime,
      endTime: draft.endTime,
      collisionClass,
      title,
    };
    const place = checkExamMarks(canPlace(candidate, items, ctx.bounds), candidate, draft.kind, collisionClass, view.marks);
    if (!place.ok) return rejected(place.message, place.conflictWithIds);
    return ready(snapshot, ctx, `${named(title)} eingetragen (jede Woche)`, [
      { store: 'recurringEvents', id: series.id, before: null, after: series },
    ], { confirmation: confirmationOf(place), resultId: candidate.id });
  }

  if (isHort) {
    const hort: HortContainer = {
      ...base,
      schemaVersion: SCHEMA_VERSIONS.hortContainer,
      id: ctx.makeId('hort'),
      title,
      date: draft.date,
      startTime: draft.startTime,
      endTime: draft.endTime,
      recurringEventId: null,
      notes: null,
    };
    const place = canPlace(hort, items, ctx.bounds);
    if (!place.ok) return rejected(place.message, place.conflictWithIds);
    return ready(snapshot, ctx, `${named(title)} eingetragen`, [{ store: 'hortContainers', id: hort.id, before: null, after: hort }], {
      resultId: hort.id,
    });
  }

  const event: CalendarEvent = {
    ...base,
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    id: ctx.makeId('termin'),
    title,
    kind: draft.kind,
    collisionClass,
    date: draft.date,
    startTime: draft.startTime,
    endTime: draft.endTime,
    recurringEventId: null,
    packageRef: null,
    hortContainerId: null,
    notes: null,
  };
  const place = checkExamMarks(canPlace(event, items, ctx.bounds), event, draft.kind, collisionClass, view.marks);
  if (!place.ok) return rejected(place.message, place.conflictWithIds);
  return ready(snapshot, ctx, `${named(title)} eingetragen`, [{ store: 'calendarEvents', id: event.id, before: null, after: event }], {
    confirmation: confirmationOf(place),
    resultId: event.id,
  });
}

/** Entfernen. Bei Vorkommen: scope 'one' traegt eine Ausnahme ein, 'all' entfernt die Serie. */
export function planRemove(snapshot: CalendarSnapshot, id: Id, scope: SeriesScope | undefined, ctx: PlanContext): Plan {
  const { view } = snapshot;
  const entry = view.entries.get(id);
  if (!entry) return { status: 'unchanged' };
  const label = `${named(entry.title)} entfernt`;
  const displacedFor = (): Displaced | null => {
    if (entry.type !== 'hort' || !entry.hort) return null;
    const ids = tasksOfHort(entry.hort, view.events).map((t) => t.id);
    return { ids, change: 'moved', message: displacedMessage(ids.length) };
  };

  if (entry.series && entry.occurrenceDate) {
    if (!scope) return { status: 'needsScope' };
    const series = entry.series;
    if (scope === 'one') {
      const next: RecurringEvent = {
        ...series,
        exceptionDates: [...new Set([...series.exceptionDates, entry.occurrenceDate])].sort(),
        updatedAt: ctx.clock(),
      };
      return ready(snapshot, ctx, label, [{ store: 'recurringEvents', id: series.id, before: series, after: next }], {
        displaced: displacedFor(),
        resultId: null,
      });
    }
    return ready(snapshot, ctx, `${label} (jede Woche)`, [{ store: 'recurringEvents', id: series.id, before: series, after: null }], {
      displaced: displacedFor(),
      resultId: null,
    });
  }
  if (entry.type === 'hort' && entry.hort) {
    return ready(snapshot, ctx, label, [{ store: 'hortContainers', id, before: entry.hort, after: null }], {
      displaced: displacedFor(),
      resultId: null,
    });
  }
  if (!entry.event) return { status: 'unchanged' };
  return ready(snapshot, ctx, label, [{ store: 'calendarEvents', id, before: entry.event, after: null }], { resultId: null });
}

export type PreviewStatus = 'ok' | 'confirm' | 'reject';

/** Schnelle Pruefung waehrend des Ziehens (wie „nur dieser Termin“). */
export function previewPlacement(
  snapshot: CalendarSnapshot,
  id: Id,
  date: IsoDate,
  startTime: TimeOfDay,
  endTime: TimeOfDay,
  ctx: PlanContext,
): { status: PreviewStatus; message: string | null } {
  const plan = planUpdate(snapshot, { id, date, startTime, endTime, scope: 'one' }, ctx);
  if (plan.status === 'rejected') return { status: 'reject', message: plan.message };
  if (plan.status === 'ready' && plan.confirmation) return { status: 'confirm', message: plan.confirmation.message };
  return { status: 'ok', message: null };
}
