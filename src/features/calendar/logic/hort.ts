// Hort-Rahmen: Zuordnung von Aufgaben und Veraendern der Hortzeit.
// Grundsatz: Es wird nie automatisch umgeplant oder geloescht. Faellt eine Aufgabe
// aus dem Hort heraus, bleibt sie unveraendert im Kalender; das Kind entscheidet.

import type { CalendarEvent, HortContainer, Id, TimeOfDay } from '../../../types';
import type { Clock } from './clock';
import {
  DEFAULT_DAY_BOUNDS,
  MIN_BLOCK_MINUTES,
  isOnGrid,
  parseTimeOfDay,
  rangeContains,
  rangeOf,
  rangesOverlap,
  type DayBounds,
  type MinuteRange,
} from './time';

/** Lage eines Eintrags relativ zu den Horten seines Tages. */
export type HortPlacement = 'inside' | 'partial' | 'outside';

export interface HortAssignmentInfo {
  placement: HortPlacement;
  /** Hort, der den Eintrag vollstaendig enthaelt (nur bei 'inside'). */
  hortId: Id | null;
  /** Horte, die den Eintrag nur teilweise ueberdecken (nur bei 'partial'). */
  partialHortIds: Id[];
}

export interface HortAssignmentResult {
  /** Alle Eintraege in Eingabereihenfolge; unveraenderte Eintraege sind dieselben Objekte. */
  events: CalendarEvent[];
  /** Je Eintrag (nur Aufgaben und flexible Eintraege) die Lage zum Hort. */
  info: Record<Id, HortAssignmentInfo>;
  /** Aufgaben, die teilweise ausserhalb eines Horts liegen (bleiben erhalten). */
  partiallyOutsideIds: Id[];
}

/** Welche Klassen in einem Hort liegen koennen. */
function nestable(event: CalendarEvent): boolean {
  return event.collisionClass === 'aufgabe' || event.collisionClass === 'flexibel';
}

/**
 * Leitet hortContainerId aus vollstaendiger zeitlicher Enthaltung ab.
 * Teilweise ausserhalb liegende Eintraege bleiben erhalten (hortContainerId = null)
 * und werden in info/partiallyOutsideIds markiert. Exklusive Termine und Rahmen
 * selbst bekommen nie eine hortContainerId.
 * updatedAt wird nur bei tatsaechlicher Aenderung und nur mit uebergebener Uhr gesetzt.
 */
export function assignHortContainers(
  events: readonly CalendarEvent[],
  horts: readonly HortContainer[],
  options: { clock?: Clock } = {},
): HortAssignmentResult {
  const info: Record<Id, HortAssignmentInfo> = {};
  const partiallyOutsideIds: Id[] = [];
  const now = options.clock?.();

  const result = events.map((event) => {
    let target: Id | null = null;
    if (nestable(event)) {
      const r = rangeOf(event);
      const sameDay = horts.filter((h) => h.date === event.date);
      const container = sameDay.find((h) => rangeContains(rangeOf(h), r)) ?? null;
      const partial = container ? [] : sameDay.filter((h) => rangesOverlap(rangeOf(h), r)).map((h) => h.id);
      const placement: HortPlacement = container ? 'inside' : partial.length > 0 ? 'partial' : 'outside';
      info[event.id] = { placement, hortId: container?.id ?? null, partialHortIds: partial };
      if (placement === 'partial' && event.collisionClass === 'aufgabe') partiallyOutsideIds.push(event.id);
      target = container?.id ?? null;
    }
    if (event.hortContainerId === target) return event;
    return { ...event, hortContainerId: target, updatedAt: now ?? event.updatedAt };
  });

  return { events: result, info, partiallyOutsideIds };
}

/** Art der Hort-Aenderung, passend fuer die Rueckfrage an das Kind. */
export type HortChange = 'endsEarlier' | 'startsLater' | 'moved' | 'longer' | 'unchanged';

export type HortChangeResult =
  | {
      ok: true;
      hort: HortContainer;
      change: HortChange;
      /** Aufgaben, die vorher im Hort lagen und jetzt nicht mehr vollstaendig. */
      displacedEventIds: Id[];
      /** Kurzer Hinweis oder null, wenn keine Aufgabe betroffen ist. */
      message: string | null;
    }
  | { ok: false; reason: 'invalid_time' | 'too_short' | 'off_grid' | 'outside_day'; message: string };

function classifyChange(oldR: MinuteRange, newR: MinuteRange): HortChange {
  if (oldR.start === newR.start && oldR.end === newR.end) return 'unchanged';
  if (newR.start <= oldR.start && newR.end >= oldR.end) return 'longer';
  if (newR.start === oldR.start && newR.end < oldR.end) return 'endsEarlier';
  if (newR.end === oldR.end && newR.start > oldR.start) return 'startsLater';
  if (newR.end - newR.start === oldR.end - oldR.start) return 'moved';
  return newR.end < oldR.end ? 'endsEarlier' : 'startsLater';
}

/**
 * Hort verschieben, verlaengern oder verkuerzen.
 * Gibt einen neuen Hort zurueck und nennt verdraengte Aufgaben – aendert, verschiebt
 * oder loescht aber KEINE Aufgabe. tasksInside darf beliebige Eintraege enthalten;
 * betrachtet werden Aufgaben des Hort-Tages, die zum Hort gehoeren
 * (hortContainerId === hort.id) oder vorher vollstaendig in ihm lagen.
 */
export function resizeOrMoveHort(
  hort: HortContainer,
  newStart: TimeOfDay,
  newEnd: TimeOfDay,
  tasksInside: readonly CalendarEvent[],
  options: { clock: Clock; dayBounds?: DayBounds },
): HortChangeResult {
  const bounds = options.dayBounds ?? DEFAULT_DAY_BOUNDS;
  const s = parseTimeOfDay(newStart);
  const e = parseTimeOfDay(newEnd);
  if (s === null || e === null) return { ok: false, reason: 'invalid_time', message: 'Diese Uhrzeit passt nicht ganz.' };
  if (e - s < MIN_BLOCK_MINUTES) {
    return { ok: false, reason: 'too_short', message: `Die Hortzeit dauert mindestens ${MIN_BLOCK_MINUTES} Minuten.` };
  }
  if (!isOnGrid(s) || !isOnGrid(e)) {
    return { ok: false, reason: 'off_grid', message: 'Die Hortzeit beginnt und endet in 15-Minuten-Schritten.' };
  }
  if (s < bounds.startMinutes || e > bounds.endMinutes) {
    return { ok: false, reason: 'outside_day', message: 'Diese Zeit liegt außerhalb deines Tages.' };
  }

  const oldR = rangeOf(hort);
  const newR: MinuteRange = { start: s, end: e };
  const belonging = tasksInside.filter(
    (t) =>
      t.date === hort.date &&
      t.collisionClass === 'aufgabe' &&
      (t.hortContainerId === hort.id || rangeContains(oldR, rangeOf(t))),
  );
  const displacedEventIds = belonging.filter((t) => !rangeContains(newR, rangeOf(t))).map((t) => t.id);
  const change = classifyChange(oldR, newR);
  const updated: HortContainer =
    change === 'unchanged' ? hort : { ...hort, startTime: newStart, endTime: newEnd, updatedAt: options.clock() };

  return {
    ok: true,
    hort: updated,
    change,
    displacedEventIds,
    message: displacedMessage(displacedEventIds.length),
  };
}

/** Sachlicher Hinweis zur Anzahl verdraengter Aufgaben (null bei 0). */
export function displacedMessage(count: number): string | null {
  if (count <= 0) return null;
  if (count === 1) return 'Eine Aufgabe liegt jetzt außerhalb der Hortzeit. Sie bleibt in deinem Kalender.';
  return `${count} Aufgaben liegen jetzt außerhalb der Hortzeit. Sie bleiben in deinem Kalender.`;
}

/**
 * Rueckfrage an das Kind fuer eine verdraengte Aufgabe, z.B.
 * „Du möchtest heute früher aus dem Hort gehen. Wann möchtest du stattdessen Mathe machen?“
 */
export function buildDisplacedPrompt(title: string, change: HortChange = 'endsEarlier'): string {
  const what = title.trim() === '' ? 'deine Aufgabe' : title.trim();
  const intro =
    change === 'startsLater'
      ? 'Du möchtest heute später in den Hort gehen.'
      : change === 'moved'
        ? 'Deine Hortzeit ist heute anders.'
        : 'Du möchtest heute früher aus dem Hort gehen.';
  return `${intro} Wann möchtest du stattdessen ${what} machen?`;
}
