// Woechentliche Reflexion (Produktkonzept §18), rein.
//
// - Alles freiwillig. Ueberspringen speichert nichts; eine Reflexion ganz ohne Antwort wird
//   nie angelegt. Jede Antwort ist sofort speicherbar (Patch wie bei der Tagesreflexion).
// - Eine Reflexion je Woche (deterministische ID), jederzeit ergaenzbar – auch fuer
//   vergangene oder nicht abgeschlossene Wochen, nicht nur am Freitag.
// - Aeltere Datensaetze (mood/proudOf/wasHard/nextWeekIdea) bleiben gueltig und unveraendert.
// - Antworten steuern nichts automatisch; die Ideen fuer naechste Woche werden hoechstens
//   bei der naechsten Wochenplanung wieder gezeigt (previousWeekIdeas).

import {
  SCHEMA_VERSIONS,
  type IsoDate,
  type IsoDateTime,
  type Rating,
  type WeekId,
  type WeeklyNextWeekOption,
  type WeeklyReflection,
} from '../../../types';
import { addDays, isoWeekIdOf, mondayOfWeek } from '../../../utils/dates';
import { isRating } from '../../profile/logic/rating';
import { NEXT_WEEK_OPTION_LABELS, WEEKLY_REFLECTION_MESSAGES } from './texts';

export const NEXT_WEEK_OPTION_IDS: readonly WeeklyNextWeekOption[] = [
  'besser-verteilen',
  'mehr-im-hort',
  'mehr-zeit-einplanen',
  'kleinere-pakete',
  'mehr-freie-zeit',
  'genauso',
  'weiss-nicht',
];

/** Diese Optionen stehen nur allein (sie widersprechen „etwas anders machen“). */
export const EXCLUSIVE_NEXT_WEEK_OPTIONS: readonly WeeklyNextWeekOption[] = ['genauso', 'weiss-nicht'];

export const NEXT_WEEK_OWN_MAX = 200;

export type WeeklyQuestionId = 'satisfaction' | 'freeTime' | 'splitting' | 'nextWeek';
export const WEEKLY_REFLECTION_ORDER: readonly WeeklyQuestionId[] = ['satisfaction', 'freeTime', 'splitting', 'nextWeek'];

export function isNextWeekOption(v: unknown): v is WeeklyNextWeekOption {
  return (NEXT_WEEK_OPTION_IDS as readonly unknown[]).includes(v);
}

/** Deterministische ID: eine Reflexion je Woche. */
export function weeklyReflectionId(weekId: WeekId): string {
  return `wochenreflexion:${weekId}`;
}

export function emptyWeeklyReflection(weekId: WeekId, now: IsoDateTime): WeeklyReflection {
  return {
    id: weeklyReflectionId(weekId),
    schemaVersion: SCHEMA_VERSIONS.weeklyReflection,
    createdAt: now,
    updatedAt: now,
    weekId,
    mood: null,
    proudOf: null,
    wasHard: null,
    nextWeekIdea: null,
    satisfaction: null,
    freeTime: null,
    splitting: null,
    nextWeekOptions: [],
    nextWeekOwn: null,
    showInPlanning: null,
  };
}

export type NormalizedWeeklyReflection = Required<WeeklyReflection>;

/** Aeltere Datensaetze fuer die Anzeige vervollstaendigen. Aendert nichts Gespeichertes. */
export function normalizeWeeklyReflection(r: WeeklyReflection): NormalizedWeeklyReflection {
  return {
    ...r,
    satisfaction: r.satisfaction ?? null,
    freeTime: r.freeTime ?? null,
    splitting: r.splitting ?? null,
    nextWeekOptions: r.nextWeekOptions ?? [],
    nextWeekOwn: r.nextWeekOwn ?? null,
    showInPlanning: r.showInPlanning ?? null,
  };
}

/** Zufriedenheit: neues Feld, sonst das aeltere mood. */
export function effectiveWeeklySatisfaction(r: Pick<WeeklyReflection, 'satisfaction' | 'mood'>): Rating | null {
  return r.satisfaction ?? r.mood ?? null;
}

/** Ein Teil der Antworten; undefined = unveraendert (uebersprungen), null bzw. [] = Antwort entfernen. */
export interface WeeklyReflectionPatch {
  satisfaction?: Rating | null;
  freeTime?: Rating | null;
  splitting?: Rating | null;
  nextWeekOptions?: readonly WeeklyNextWeekOption[];
  nextWeekOwn?: string | null;
  showInPlanning?: boolean | null;
}

export interface WeeklyReflectionFieldError {
  field: keyof WeeklyReflectionPatch | 'weekId';
  message: string;
}

export type MergeWeeklyResult =
  | { ok: true; reflection: WeeklyReflection; changed: boolean }
  | { ok: false; errors: WeeklyReflectionFieldError[] };

function comparable(r: WeeklyReflection): string {
  return JSON.stringify(normalizeWeeklyReflection({ ...r, updatedAt: '' }));
}

/**
 * Auswahl umschalten (Hilfe fuer die UI): „genauso“/„weiss-nicht“ ersetzen alle anderen,
 * jede andere Option entfernt diese beiden. Ergebnis in fester Reihenfolge.
 */
export function toggleNextWeekOption(
  current: readonly WeeklyNextWeekOption[],
  option: WeeklyNextWeekOption,
): WeeklyNextWeekOption[] {
  if (current.includes(option)) return NEXT_WEEK_OPTION_IDS.filter((id) => id !== option && current.includes(id));
  if (EXCLUSIVE_NEXT_WEEK_OPTIONS.includes(option)) return [option];
  const kept = current.filter((id) => !EXCLUSIVE_NEXT_WEEK_OPTIONS.includes(id));
  return NEXT_WEEK_OPTION_IDS.filter((id) => id === option || kept.includes(id));
}

/**
 * Legt die Reflexion einer Woche an bzw. ergaenzt sie. Nur angegebene Felder aendern sich;
 * ein leerer Patch aendert nichts. Kuenftige Wochen (Montag nach today) koennen nicht neu
 * angelegt werden. existing darf ein aelterer Datensatz (andere ID, ohne neue Felder) sein.
 */
export function mergeWeeklyReflection(
  existing: WeeklyReflection | undefined,
  weekId: WeekId,
  patch: WeeklyReflectionPatch,
  today: IsoDate,
  now: IsoDateTime,
): MergeWeeklyResult {
  const monday = mondayOfWeek(weekId);
  if (!monday) return { ok: false, errors: [{ field: 'weekId', message: WEEKLY_REFLECTION_MESSAGES.week }] };
  if (!existing && monday > today) return { ok: false, errors: [{ field: 'weekId', message: WEEKLY_REFLECTION_MESSAGES.future }] };
  const errors: WeeklyReflectionFieldError[] = [];
  const base = existing ?? emptyWeeklyReflection(weekId, now);
  const next: WeeklyReflection = { ...base };
  const p = patch ?? {};

  for (const field of ['satisfaction', 'freeTime', 'splitting'] as const) {
    const v = p[field];
    if (v === undefined) continue;
    if (v !== null && !isRating(v)) errors.push({ field, message: WEEKLY_REFLECTION_MESSAGES.invalid });
    else next[field] = v;
  }
  if (p.nextWeekOptions !== undefined) {
    const list = p.nextWeekOptions;
    if (!Array.isArray(list) || !list.every(isNextWeekOption)) {
      errors.push({ field: 'nextWeekOptions', message: WEEKLY_REFLECTION_MESSAGES.invalid });
    } else {
      const unique = NEXT_WEEK_OPTION_IDS.filter((id) => list.includes(id));
      if (unique.length > 1 && unique.some((id) => EXCLUSIVE_NEXT_WEEK_OPTIONS.includes(id))) {
        errors.push({ field: 'nextWeekOptions', message: WEEKLY_REFLECTION_MESSAGES.exclusive });
      } else next.nextWeekOptions = unique;
    }
  }
  if (p.nextWeekOwn !== undefined) {
    const clean = typeof p.nextWeekOwn === 'string' ? p.nextWeekOwn.trim() : '';
    if (clean.length > NEXT_WEEK_OWN_MAX) errors.push({ field: 'nextWeekOwn', message: WEEKLY_REFLECTION_MESSAGES.ownTooLong(NEXT_WEEK_OWN_MAX) });
    else next.nextWeekOwn = clean === '' ? null : clean;
  }
  if (p.showInPlanning !== undefined) {
    if (p.showInPlanning !== null && typeof p.showInPlanning !== 'boolean') errors.push({ field: 'showInPlanning', message: WEEKLY_REFLECTION_MESSAGES.invalid });
    else next.showInPlanning = p.showInPlanning;
  }
  if (errors.length) return { ok: false, errors };

  const changed = !existing || comparable(next) !== comparable(base);
  return { ok: true, reflection: changed ? { ...next, updatedAt: now } : base, changed };
}

/** Wurde mindestens eine Frage beantwortet (auch aeltere Felder)? showInPlanning zaehlt nicht. */
export function hasAnyWeeklyAnswer(r: WeeklyReflection): boolean {
  const text = (v: string | null | undefined) => (v ?? '').trim() !== '';
  return (
    r.mood != null ||
    text(r.proudOf) ||
    text(r.wasHard) ||
    text(r.nextWeekIdea) ||
    r.satisfaction != null ||
    r.freeTime != null ||
    r.splitting != null ||
    (r.nextWeekOptions?.length ?? 0) > 0 ||
    text(r.nextWeekOwn)
  );
}

// ------------------------------------------------------------------ Ideen fuer die naechste Planung

export interface PlanningIdea {
  /** Option der Wochenreflexion oder 'eigene' (eigene Antwort bzw. aelteres nextWeekIdea). */
  id: WeeklyNextWeekOption | 'eigene';
  label: string;
}

export interface PlanningIdeas {
  /** Woche, in der die Ideen notiert wurden. */
  fromWeekId: WeekId;
  reflectionId: string;
  ideas: PlanningIdea[];
}

/** Vorwoche einer Woche (null bei ungueltiger WeekId). */
export function previousWeekId(weekId: WeekId): WeekId | null {
  const monday = mondayOfWeek(weekId);
  const prev = monday ? addDays(monday, -7) : null;
  return prev ? isoWeekIdOf(prev) : null;
}

/**
 * Die vom Kind ausgewaehlten Ideen einer Wochenreflexion, wie sie bei der naechsten
 * Wochenplanung wieder gezeigt werden duerfen. „Das weiß ich noch nicht“ ist keine Idee.
 * null, wenn nichts ausgewaehlt ist oder das Kind sie nicht wieder sehen moechte.
 */
export function planningIdeasFrom(reflection: WeeklyReflection | null | undefined): PlanningIdeas | null {
  if (!reflection || reflection.showInPlanning === false) return null;
  const ideas: PlanningIdea[] = (reflection.nextWeekOptions ?? [])
    .filter((id) => id !== 'weiss-nicht' && isNextWeekOption(id))
    .map((id) => ({ id, label: NEXT_WEEK_OPTION_LABELS[id] }));
  const own = (reflection.nextWeekOwn ?? reflection.nextWeekIdea ?? '').trim();
  if (own !== '') ideas.push({ id: 'eigene', label: own });
  return ideas.length > 0 ? { fromWeekId: reflection.weekId, reflectionId: reflection.id, ideas } : null;
}
