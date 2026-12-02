// Auslastung eines Tages: nachvollziehbare Minuten-Regeln statt Pseudo-Scores.
// Hinweise sind freundliche Fragen, loesen selten aus und planen nie um.

import type { CalendarEvent, HortContainer, IsoDate } from '../../../types';
import { rangeOf, unionMinutes, type DayBounds, type MinuteRange } from './time';

export interface DayLoad {
  date: IsoDate;
  /** Minuten zwischen den Tagesgrenzen. */
  dayMinutes: number;
  /** Anzahl Aufgaben-Bloecke (Klasse 'aufgabe'). */
  taskCount: number;
  /** Minuten mit Aufgaben (Vereinigung; nichts doppelt). */
  taskMinutes: number;
  /** Davon innerhalb eines Horts – keine zusaetzliche Last, nur Aufschluesselung. */
  taskMinutesInHort: number;
  /** Minuten mit exklusiven Terminen (Schule, Sport …). */
  exclusiveMinutes: number;
  /** Hort-Rahmenzeit; zaehlt NICHT als belegte Zeit. */
  hortMinutes: number;
  /** Geplante flexible Zeit (Spielen, Freizeit). */
  flexibleMinutes: number;
  /** Minuten ohne Aufgabe und ohne exklusiven Termin (flexible Zeit und Hort-Freizeit zaehlen als frei). */
  freeMinutes: number;
  /** Minuten, in denen gar nichts geplant ist (auch keine flexible Zeit). */
  unplannedMinutes: number;
}

export interface DayLoadOptions {
  date: IsoDate;
  dayBounds: DayBounds;
}

/**
 * Berechnet die Auslastung eines Tages. Alle Werte sind auf die Tagesgrenzen beschnitten.
 * Belegt = Vereinigung aus Aufgaben und exklusiven Terminen, die Hort-Rahmenzeit
 * selbst zaehlt nicht – Aufgaben im Hort werden also genau einmal gezaehlt.
 */
export function computeDayLoad(
  events: readonly CalendarEvent[],
  horts: readonly HortContainer[],
  options: DayLoadOptions,
): DayLoad {
  const clip: MinuteRange = { start: options.dayBounds.startMinutes, end: options.dayBounds.endMinutes };
  const dayEvents = events.filter((e) => e.date === options.date);
  const byClass = (c: CalendarEvent['collisionClass']) => dayEvents.filter((e) => e.collisionClass === c).map(rangeOf);
  const tasks = byClass('aufgabe');
  const exclusive = byClass('exklusiv');
  const flexible = byClass('flexibel');
  // Rahmen koennen auch als CalendarEvent (z.B. aus Serien) vorkommen.
  const hortRanges = [...horts.filter((h) => h.date === options.date).map(rangeOf), ...byClass('rahmen')];

  const taskMinutes = unionMinutes(tasks, clip);
  const taskMinutesInHort = unionMinutes(
    tasks.flatMap((t) => hortRanges.map((h) => intersect(t, h))),
    clip,
  );
  const dayMinutes = clip.end - clip.start;
  const busy = unionMinutes([...tasks, ...exclusive], clip);
  const planned = unionMinutes([...tasks, ...exclusive, ...flexible], clip);

  return {
    date: options.date,
    dayMinutes,
    taskCount: tasks.length,
    taskMinutes,
    taskMinutesInHort,
    exclusiveMinutes: unionMinutes(exclusive, clip),
    hortMinutes: unionMinutes(hortRanges, clip),
    flexibleMinutes: unionMinutes(flexible, clip),
    freeMinutes: dayMinutes - busy,
    unplannedMinutes: dayMinutes - planned,
  };
}

function intersect(a: MinuteRange, b: MinuteRange): MinuteRange {
  return { start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) };
}

// Schwellen fuer Planungshinweise (bewusst grosszuegig, damit Hinweise selten erscheinen).
/** Ab so vielen Aufgabenminuten an einem Tag: „Hast du heute vielleicht etwas viel vor?“ */
export const HINT_TASK_MINUTES_HIGH = 120;
/** Ab so vielen Aufgaben-Bloecken an einem Tag: „Möchtest du eine Aufgabe … verschieben?“ */
export const HINT_TASK_COUNT_HIGH = 5;
/** Weniger freie Minuten als das (bei mind. einer Aufgabe): „… Zeit zum Spielen und Ausruhen?“ */
export const HINT_FREE_MINUTES_LOW = 60;

export type PlanningHintCode = 'viel_vor' | 'aufgabe_verschieben' | 'zeit_zum_spielen';

export interface PlanningHint {
  code: PlanningHintCode;
  /** Freundliche Frage aus Produktkonzept §9 – keine Anweisung. */
  message: string;
}

export const PLANNING_HINT_MESSAGES: Readonly<Record<PlanningHintCode, string>> = {
  viel_vor: 'Hast du heute vielleicht etwas viel vor?',
  aufgabe_verschieben: 'Möchtest du eine Aufgabe auf einen anderen Tag verschieben?',
  zeit_zum_spielen: 'Hast du noch genügend Zeit zum Spielen und Ausruhen?',
};

/**
 * Hoechstens ein Hinweis pro Tag, nach fester Reihenfolge:
 * 1. taskMinutes >= HINT_TASK_MINUTES_HIGH  -> viel_vor
 * 2. taskCount   >= HINT_TASK_COUNT_HIGH    -> aufgabe_verschieben
 * 3. freeMinutes <  HINT_FREE_MINUTES_LOW   -> zeit_zum_spielen
 * Ohne Aufgaben gibt es nie einen Hinweis (keine Daten -> keine Aussage).
 */
export function suggestPlanningHint(dayLoad: DayLoad): PlanningHint | null {
  if (dayLoad.taskCount === 0) return null;
  const code: PlanningHintCode | null =
    dayLoad.taskMinutes >= HINT_TASK_MINUTES_HIGH
      ? 'viel_vor'
      : dayLoad.taskCount >= HINT_TASK_COUNT_HIGH
        ? 'aufgabe_verschieben'
        : dayLoad.freeMinutes < HINT_FREE_MINUTES_LOW
          ? 'zeit_zum_spielen'
          : null;
  return code ? { code, message: PLANNING_HINT_MESSAGES[code] } : null;
}
