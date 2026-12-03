// Taegliche Selbstreflexion (Produktkonzept §17), rein.
//
// - Alles ist freiwillig und ueberspringbar. Ueberspringen speichert nichts; eine Reflexion
//   ganz ohne Antwort wird nie angelegt.
// - Eine Reflexion je Tag (deterministische ID, idempotent, jederzeit ergaenzbar) –
//   unabhaengig davon, ob die Aufgaben des Tages erledigt sind.
// - Antworten steuern nichts: keine Regel leitet aus ihnen etwas ab, kein Plan aendert sich,
//   keine Folge einer „negativen“ Antwort. Hilfe holen ist nie negativ formuliert.
// - Arbeitszeit ist freiwillig und ungefaehr (keine Stoppuhr, kein Geschwindigkeitstest).
//   Der Vergleich mit der geplanten Dauer liefert nur neutrale Zahlen.

import {
  SCHEMA_VERSIONS,
  type DailyDifficulty,
  type DailyHelpNeeded,
  type DailyHelpedOption,
  type DailyLocation,
  type DailyPackageMinutes,
  type DailyPlanWorked,
  type DailyReflection,
  type DailyTomorrowOption,
  type IsoDate,
  type IsoDateTime,
  type Rating,
} from '../../../types';
import { addDays, parseIsoDate } from '../../../utils/dates';
import { SMILEYS, isRating, type SmileyId } from '../../profile/logic/rating';
import type { DayView } from './dayView';
import { lastPackageEnd } from './dayView';
import { refKey, sameRef, type DayMoment, type ItemRef } from './items';
import { PLAN_ACTUAL_NOTE } from './texts';

// ------------------------------------------------------------------ Texte und Fragen

export const DAILY_REFLECTION_TEXTS = {
  intro: 'Magst du kurz auf deinen Tag zurückschauen? Du kannst jede Frage überspringen.',
  skip: 'Überspringen',
  next: 'Weiter',
  later: 'Später weitermachen',
  done: 'Danke fürs Zurückschauen!',
  allSkipped: 'Du hast heute alles übersprungen. Das ist in Ordnung.',
  /** Hilfe holen ist nie negativ. */
  helpNote: 'Nachfragen gehört zum Lernen dazu.',
  minutesNote: 'Nur wenn du magst. Ungefähr reicht.',
} as const;

export interface SmileyAnswerOption {
  id: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

export interface ChoiceOption<T extends string> {
  id: T;
  label: string;
}

function smileyOptions(labels: Readonly<Record<SmileyId, string>>): SmileyAnswerOption[] {
  return SMILEYS.map((s) => ({ id: s.id, emoji: s.emoji, value: s.value, label: labels[s.id] }));
}

export const DIFFICULTY_IDS: readonly DailyDifficulty[] = ['leicht', 'mittel', 'schwierig'];
export const PLAN_WORKED_IDS: readonly DailyPlanWorked[] = ['nicht-so-gut', 'teilweise', 'gut'];
export const HELP_NEEDED_IDS: readonly DailyHelpNeeded[] = ['viel', 'etwas', 'keine'];
export const DAILY_HELPED_IDS: readonly DailyHelpedOption[] = [
  'pause',
  'mama-papa',
  'ruhe',
  'mein-plan',
  'kleine-aufgaben',
  'bewegung',
  'nachfragen',
  'selbst-ausprobieren',
  'etwas-anderes',
  'weiss-nicht',
];
export const LOCATION_IDS: readonly DailyLocation[] = ['hort', 'zuhause', 'beides', 'weiss-nicht'];
export const TOMORROW_IDS: readonly DailyTomorrowOption[] = [
  'frueher-anfangen',
  'mehr-pausen',
  'kleinere-pakete',
  'ruhiger-ort',
  'frueher-fragen',
  'genauso',
  'etwas-anderes',
  'weiss-nicht',
];

/** Vorschlaege fuer die Arbeitszeit (Minuten); jede ganze Zahl 0 … MAX ist erlaubt. */
export const WORKED_MINUTES_CHOICES: readonly number[] = [15, 30, 45, 60, 75, 90, 120];
export const MAX_WORKED_MINUTES = 600;
export const OTHER_TEXT_MAX = 200;

/** Alle Fragen mit IDs, Texten und Antwortoptionen. */
export const DAILY_REFLECTION_QUESTIONS = {
  satisfaction: {
    id: 'satisfaction',
    text: 'Wie zufrieden bist du mit deinem Tag?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Nicht so', okay: 'Es ging', sehr: 'Zufrieden' }),
  },
  difficulty: {
    id: 'difficulty',
    text: 'Wie schwer waren deine Aufgaben heute?',
    type: 'einfach',
    options: [
      { id: 'leicht', label: 'Leicht' },
      { id: 'mittel', label: 'Mittel' },
      { id: 'schwierig', label: 'Schwierig' },
    ] satisfies ChoiceOption<DailyDifficulty>[],
  },
  planWorked: {
    id: 'planWorked',
    text: 'Hat dein Plan heute geklappt?',
    type: 'einfach',
    options: [
      { id: 'nicht-so-gut', label: 'Nicht so gut' },
      { id: 'teilweise', label: 'Teilweise' },
      { id: 'gut', label: 'Gut' },
    ] satisfies ChoiceOption<DailyPlanWorked>[],
  },
  helpNeeded: {
    id: 'helpNeeded',
    text: 'Hast du heute Hilfe gebraucht?',
    hint: DAILY_REFLECTION_TEXTS.helpNote,
    type: 'einfach',
    options: [
      { id: 'viel', label: 'Ja, öfter' },
      { id: 'etwas', label: 'Ein bisschen' },
      { id: 'keine', label: 'Heute nicht' },
    ] satisfies ChoiceOption<DailyHelpNeeded>[],
  },
  helpedOptions: {
    id: 'helpedOptions',
    text: 'Was hat dir heute geholfen?',
    hint: 'Du kannst mehreres auswählen.',
    type: 'mehrfach',
    options: [
      { id: 'pause', label: 'Eine Pause' },
      { id: 'mama-papa', label: 'Mama oder Papa' },
      { id: 'ruhe', label: 'Ruhe' },
      { id: 'mein-plan', label: 'Mein Plan' },
      { id: 'kleine-aufgaben', label: 'Kleine Aufgaben' },
      { id: 'bewegung', label: 'Bewegung' },
      { id: 'nachfragen', label: 'Nachfragen' },
      { id: 'selbst-ausprobieren', label: 'Selbst ausprobieren' },
      { id: 'etwas-anderes', label: 'Etwas anderes' },
      { id: 'weiss-nicht', label: 'Weiß ich nicht' },
    ] satisfies ChoiceOption<DailyHelpedOption>[],
    otherPlaceholder: 'Was war es? (freiwillig)',
  },
  location: {
    id: 'location',
    text: 'Wo hast du heute gelernt?',
    type: 'einfach',
    options: [
      { id: 'hort', label: 'Im Hort' },
      { id: 'zuhause', label: 'Zu Hause' },
      { id: 'beides', label: 'Beides' },
      { id: 'weiss-nicht', label: 'Weiß ich nicht' },
    ] satisfies ChoiceOption<DailyLocation>[],
  },
  workedMinutes: {
    id: 'workedMinutes',
    text: 'Wie lange hast du heute ungefähr gearbeitet?',
    hint: DAILY_REFLECTION_TEXTS.minutesNote,
    type: 'minuten',
    choices: WORKED_MINUTES_CHOICES,
  },
  tomorrowDifferent: {
    id: 'tomorrowDifferent',
    text: 'Möchtest du morgen etwas anders machen?',
    type: 'einfach',
    options: [
      { id: 'frueher-anfangen', label: 'Früher anfangen' },
      { id: 'mehr-pausen', label: 'Mehr Pausen machen' },
      { id: 'kleinere-pakete', label: 'Kleinere Pakete machen' },
      { id: 'ruhiger-ort', label: 'An einem ruhigen Ort arbeiten' },
      { id: 'frueher-fragen', label: 'Früher nachfragen' },
      { id: 'genauso', label: 'Alles genauso' },
      { id: 'etwas-anderes', label: 'Etwas anderes' },
      { id: 'weiss-nicht', label: 'Weiß ich noch nicht' },
    ] satisfies ChoiceOption<DailyTomorrowOption>[],
    otherPlaceholder: 'Was möchtest du anders machen? (freiwillig)',
  },
} as const;

export type DailyQuestionId = keyof typeof DAILY_REFLECTION_QUESTIONS;

/** Anzeigereihenfolge. location erscheint nur, wenn isLocationQuestionDue gilt. */
export const DAILY_REFLECTION_ORDER: readonly DailyQuestionId[] = [
  'satisfaction',
  'difficulty',
  'planWorked',
  'helpNeeded',
  'helpedOptions',
  'location',
  'workedMinutes',
  'tomorrowDifferent',
];

export const DAILY_REFLECTION_MESSAGES = {
  invalid: 'Diese Antwort gibt es hier nicht.',
  date: 'Dieses Datum passt nicht.',
  future: 'Zurückschauen kannst du ab dem Tag selbst.',
  minutes: `Bitte gib eine Zahl von 0 bis ${MAX_WORKED_MINUTES} Minuten ein.`,
  otherTooLong: `Das ist ein bisschen lang (höchstens ${OTHER_TEXT_MAX} Zeichen).`,
} as const;

// ------------------------------------------------------------------ Datensatz

/** Deterministische ID: eine Reflexion je Tag. */
export function dailyReflectionId(date: IsoDate): string {
  return `tagesreflexion:${date}`;
}

export function emptyDailyReflection(date: IsoDate, now: IsoDateTime): DailyReflection {
  return {
    id: dailyReflectionId(date),
    schemaVersion: SCHEMA_VERSIONS.dailyReflection,
    createdAt: now,
    updatedAt: now,
    date,
    mood: null,
    wentWell: null,
    wasHard: null,
    helpedMe: null,
    packageIds: [],
    satisfaction: null,
    difficulty: null,
    planWorked: null,
    helpNeeded: null,
    helpedOptions: [],
    helpedOtherText: null,
    location: null,
    workedMinutes: null,
    packageMinutes: [],
    tomorrowDifferent: null,
    tomorrowOtherText: null,
  };
}

/** Aeltere Datensaetze (ohne Phase-6-Felder) fuer die Anzeige vervollstaendigen. Aendert nichts Gespeichertes. */
export function normalizeDailyReflection(r: DailyReflection): Required<DailyReflection> {
  return {
    ...r,
    packageIds: r.packageIds ?? [],
    satisfaction: r.satisfaction ?? null,
    difficulty: r.difficulty ?? null,
    planWorked: r.planWorked ?? null,
    helpNeeded: r.helpNeeded ?? null,
    helpedOptions: r.helpedOptions ?? [],
    helpedOtherText: r.helpedOtherText ?? null,
    location: r.location ?? null,
    workedMinutes: r.workedMinutes ?? null,
    packageMinutes: r.packageMinutes ?? [],
    tomorrowDifferent: r.tomorrowDifferent ?? null,
    tomorrowOtherText: r.tomorrowOtherText ?? null,
  };
}

/** Zufriedenheit: neues Feld, sonst das aeltere mood. */
export function effectiveSatisfaction(r: Pick<DailyReflection, 'satisfaction' | 'mood'>): Rating | null {
  return r.satisfaction ?? r.mood ?? null;
}

/** Ein Teil der Antworten; undefined = unveraendert (uebersprungen), null bzw. [] = Antwort entfernen. */
export interface DailyReflectionPatch {
  satisfaction?: Rating | null;
  difficulty?: DailyDifficulty | null;
  planWorked?: DailyPlanWorked | null;
  helpNeeded?: DailyHelpNeeded | null;
  helpedOptions?: readonly DailyHelpedOption[];
  helpedOtherText?: string | null;
  location?: DailyLocation | null;
  workedMinutes?: number | null;
  /** Je Paket setzen (minutes) bzw. entfernen (minutes null); andere Pakete bleiben. */
  packageMinutes?: ReadonlyArray<{ ref: ItemRef; minutes: number | null }>;
  tomorrowDifferent?: DailyTomorrowOption | null;
  tomorrowOtherText?: string | null;
}

export interface DailyReflectionFieldError {
  field: keyof DailyReflectionPatch | 'date';
  message: string;
}

export type MergeDailyResult =
  | { ok: true; reflection: DailyReflection; changed: boolean }
  | { ok: false; errors: DailyReflectionFieldError[] };

const oneOf =
  <T extends string>(ids: readonly T[]) =>
  (v: unknown): v is T =>
    (ids as readonly unknown[]).includes(v);

const isDifficulty = oneOf(DIFFICULTY_IDS);
const isPlanWorked = oneOf(PLAN_WORKED_IDS);
const isHelpNeeded = oneOf(HELP_NEEDED_IDS);
const isHelped = oneOf(DAILY_HELPED_IDS);
const isLocation = oneOf(LOCATION_IDS);
const isTomorrow = oneOf(TOMORROW_IDS);

function isMinutes(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_WORKED_MINUTES;
}

function isRef(v: unknown): v is ItemRef {
  const r = v as ItemRef | null;
  return r !== null && typeof r === 'object' && (r.type === 'assignmentPackage' || r.type === 'examLearningPackage') && typeof r.id === 'string' && r.id !== '';
}

function comparable(r: DailyReflection): string {
  return JSON.stringify(normalizeDailyReflection({ ...r, updatedAt: '' }));
}

/**
 * Legt die Reflexion eines Tages an bzw. ergaenzt sie. Nur angegebene Felder aendern sich;
 * ein leerer Patch aendert nichts (idempotent). Keine Abhaengigkeit von Paketen oder Plaenen.
 * existing darf ein aelterer Datensatz (andere ID, ohne neue Felder) sein – seine ID bleibt.
 */
export function mergeDailyReflection(
  existing: DailyReflection | undefined,
  date: IsoDate,
  patch: DailyReflectionPatch,
  today: IsoDate,
  now: IsoDateTime,
): MergeDailyResult {
  if (!parseIsoDate(date)) return { ok: false, errors: [{ field: 'date', message: DAILY_REFLECTION_MESSAGES.date }] };
  if (!existing && date > today) return { ok: false, errors: [{ field: 'date', message: DAILY_REFLECTION_MESSAGES.future }] };
  const errors: DailyReflectionFieldError[] = [];
  const base = existing ?? emptyDailyReflection(date, now);
  const next: DailyReflection = { ...base };
  const p = patch ?? {};

  const single = <K extends 'difficulty' | 'planWorked' | 'helpNeeded' | 'location' | 'tomorrowDifferent'>(
    field: K,
    valid: (v: unknown) => boolean,
  ) => {
    const v = p[field];
    if (v === undefined) return;
    if (v !== null && !valid(v)) errors.push({ field, message: DAILY_REFLECTION_MESSAGES.invalid });
    else (next as unknown as Record<string, unknown>)[field] = v;
  };
  if (p.satisfaction !== undefined) {
    if (p.satisfaction !== null && !isRating(p.satisfaction)) errors.push({ field: 'satisfaction', message: DAILY_REFLECTION_MESSAGES.invalid });
    else next.satisfaction = p.satisfaction;
  }
  single('difficulty', isDifficulty);
  single('planWorked', isPlanWorked);
  single('helpNeeded', isHelpNeeded);
  single('location', isLocation);
  single('tomorrowDifferent', isTomorrow);

  if (p.helpedOptions !== undefined) {
    if (!Array.isArray(p.helpedOptions) || !p.helpedOptions.every(isHelped)) errors.push({ field: 'helpedOptions', message: DAILY_REFLECTION_MESSAGES.invalid });
    else next.helpedOptions = DAILY_HELPED_IDS.filter((id) => p.helpedOptions?.includes(id));
  }
  const text = (field: 'helpedOtherText' | 'tomorrowOtherText') => {
    const v = p[field];
    if (v === undefined) return;
    const clean = (v ?? '').trim();
    if (clean.length > OTHER_TEXT_MAX) errors.push({ field, message: DAILY_REFLECTION_MESSAGES.otherTooLong });
    else next[field] = clean === '' ? null : clean;
  };
  text('helpedOtherText');
  text('tomorrowOtherText');
  // Freitexte gehoeren zu „Etwas anderes“: ohne diese Auswahl werden sie nicht aufbewahrt.
  if (!(next.helpedOptions ?? []).includes('etwas-anderes')) next.helpedOtherText = null;
  if (next.tomorrowDifferent !== 'etwas-anderes') next.tomorrowOtherText = null;

  if (p.workedMinutes !== undefined) {
    if (p.workedMinutes !== null && !isMinutes(p.workedMinutes)) errors.push({ field: 'workedMinutes', message: DAILY_REFLECTION_MESSAGES.minutes });
    else next.workedMinutes = p.workedMinutes;
  }
  if (p.packageMinutes !== undefined) {
    const list: DailyPackageMinutes[] = [...(next.packageMinutes ?? [])];
    for (const entry of p.packageMinutes) {
      if (!isRef(entry?.ref) || (entry.minutes !== null && !isMinutes(entry.minutes))) {
        errors.push({ field: 'packageMinutes', message: DAILY_REFLECTION_MESSAGES.minutes });
        continue;
      }
      const i = list.findIndex((x) => sameRef(x.ref, entry.ref));
      if (entry.minutes === null) {
        if (i >= 0) list.splice(i, 1);
      } else if (i >= 0) list[i] = { ref: { ...entry.ref }, minutes: entry.minutes };
      else list.push({ ref: { ...entry.ref }, minutes: entry.minutes });
    }
    next.packageMinutes = list.sort((a, b) => refKey(a.ref).localeCompare(refKey(b.ref)));
  }
  if (errors.length) return { ok: false, errors };

  const changed = !existing || comparable(next) !== comparable(base);
  return { ok: true, reflection: changed ? { ...next, updatedAt: now } : base, changed };
}

/** Wurde mindestens eine Frage beantwortet (auch aeltere Felder)? */
export function hasAnyDailyAnswer(r: DailyReflection): boolean {
  return (
    r.mood != null ||
    (r.wentWell ?? '').trim() !== '' ||
    (r.wasHard ?? '').trim() !== '' ||
    (r.helpedMe ?? '').trim() !== '' ||
    r.satisfaction != null ||
    r.difficulty != null ||
    r.planWorked != null ||
    r.helpNeeded != null ||
    (r.helpedOptions?.length ?? 0) > 0 ||
    r.location != null ||
    r.workedMinutes != null ||
    (r.packageMinutes?.length ?? 0) > 0 ||
    r.tomorrowDifferent != null
  );
}

// ------------------------------------------------------------------ gelegentliche Lernort-Frage

/** Kein Lernort angegeben in so vielen Tagen vor dem Tag. */
export const LOCATION_QUIET_DAYS = 7;
/** Hoechstens an jedem so-vielten Reflexionstag. */
export const LOCATION_EVERY_NTH_REFLECTION = 3;

/**
 * „Wo hast du heute gelernt?“ wird nur gelegentlich gefragt. Regel (deterministisch):
 * - Hat die Reflexion dieses Tages schon einen Lernort, bleibt die Frage sichtbar (aenderbar).
 * - Sonst nur, wenn in den 7 Tagen davor kein Lernort angegeben wurde UND die Zahl der
 *   frueheren Reflexionstage (Datum vor diesem Tag) durch 3 teilbar ist
 *   (also am 1., 4., 7. … Reflexionstag). Wer die Frage ueberspringt, wird so erst drei
 *   Reflexionstage spaeter wieder gefragt.
 */
export function isLocationQuestionDue(date: IsoDate, reflections: readonly Pick<DailyReflection, 'date' | 'location'>[]): boolean {
  if (reflections.some((r) => r.date === date && r.location != null)) return true;
  const quietFrom = addDays(date, -LOCATION_QUIET_DAYS) ?? date;
  if (reflections.some((r) => r.date >= quietFrom && r.date < date && r.location != null)) return false;
  const earlierDays = new Set(reflections.filter((r) => r.date < date).map((r) => r.date)).size;
  return earlierDays % LOCATION_EVERY_NTH_REFLECTION === 0;
}

/** Fragen dieses Tages in Anzeigereihenfolge (location nur, wenn faellig). */
export function dailyQuestionsFor(date: IsoDate, reflections: readonly Pick<DailyReflection, 'date' | 'location'>[]): DailyQuestionId[] {
  const withLocation = isLocationQuestionDue(date, reflections);
  return DAILY_REFLECTION_ORDER.filter((id) => id !== 'location' || withLocation);
}

// ------------------------------------------------------------------ Angebot

export const REFLECTION_OFFER_TEXTS = {
  text: 'Magst du kurz auf deinen Tag zurückschauen?',
  accept: 'Ja, gern',
  dismiss: 'Nicht jetzt',
  /** Immer erreichbarer, dezenter Einstieg (auch an Tagen ohne Pakete). */
  manual: 'Auf den Tag zurückschauen',
  edit: 'Rückblick ergänzen',
} as const;

export type ReflectionOfferReason =
  | 'paket-geschafft'
  | 'nach-letztem-block'
  | 'noch-nicht'
  | 'keine-pakete'
  | 'nicht-heute'
  | 'zurueckgestellt'
  | 'vorhanden';

export interface ReflectionOffer {
  /** Dezentes Angebot zeigen? Nie erzwungen. */
  offered: boolean;
  reason: ReflectionOfferReason;
  /** Manuell ist die Reflexion immer moeglich (nicht fuer zukuenftige Tage). */
  manualAvailable: boolean;
}

/**
 * Wann wird die Reflexion ANGEBOTEN (nur fuer den heutigen Tag, hoechstens bis „Nicht jetzt“):
 * sobald ein Paket des Tages geschafft ist oder das letzte geplante Paket (Hausaufgabe/Lernen)
 * zu Ende ist. Ohne Pakete kein Angebot, aber manuell moeglich. Nach „Nicht jetzt“
 * (dismissedOn = Tag) und wenn es schon eine Reflexion mit Antworten gibt: kein Angebot.
 */
export function isReflectionOffered(
  view: Pick<DayView, 'date' | 'packages'>,
  now: DayMoment,
  state: { reflection?: DailyReflection | null; dismissedOn?: IsoDate | null } = {},
): ReflectionOffer {
  const manualAvailable = view.date <= now.date;
  const no = (reason: ReflectionOfferReason): ReflectionOffer => ({ offered: false, reason, manualAvailable });
  if (view.date !== now.date) return no('nicht-heute');
  if (state.reflection && hasAnyDailyAnswer(state.reflection)) return no('vorhanden');
  if (state.dismissedOn === view.date) return no('zurueckgestellt');
  if (view.packages.length === 0) return no('keine-pakete');
  if (view.packages.some((p) => p.status === 'geschafft')) return { offered: true, reason: 'paket-geschafft', manualAvailable };
  const end = lastPackageEnd(view);
  if (end !== null && now.time !== null && now.time >= end) return { offered: true, reason: 'nach-letztem-block', manualAvailable };
  return no('noch-nicht');
}

// ------------------------------------------------------------------ geplant vs. tatsaechlich

export interface PlannedActualRow {
  ref: ItemRef;
  title: string;
  plannedMinutes: number;
  /** Eigene Angabe, null = nicht angegeben. */
  actualMinutes: number | null;
}

export interface PlannedActual {
  date: IsoDate;
  /** Summe der geplanten Dauer aller Pakete des Tages. */
  plannedMinutes: number;
  plannedCount: number;
  /** Angegebene Arbeitszeit: workedMinutes, sonst Summe der Paket-Angaben, sonst null. */
  actualMinutes: number | null;
  actualSource: 'tag' | 'pakete' | null;
  /** actual - planned (nur Zahl, keine Wertung); null ohne Angabe. */
  differenceMinutes: number | null;
  rows: PlannedActualRow[];
  /** Neutrale Zeilen, z. B. „Geplant: 45 Min“, „Gearbeitet: ungefähr 50 Min“. */
  lines: string[];
  note: string;
}

function minutesText(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} Min`;
  return r === 0 ? `${h} Std` : `${h} Std ${r} Min`;
}

/** Neutrale Gegenueberstellung von geplanter und angegebener Zeit. Keine Daten → keine Aussage. */
export function comparePlannedActual(
  view: Pick<DayView, 'date' | 'packages'>,
  reflection: Pick<DailyReflection, 'workedMinutes' | 'packageMinutes'> | null | undefined,
): PlannedActual {
  const own = reflection?.packageMinutes ?? [];
  const rows: PlannedActualRow[] = view.packages.map((p) => ({
    ref: p.ref,
    title: p.title,
    plannedMinutes: p.plannedMinutes,
    actualMinutes: own.find((x) => sameRef(x.ref, p.ref))?.minutes ?? null,
  }));
  const plannedMinutes = rows.reduce((s, r) => s + r.plannedMinutes, 0);
  let actualMinutes: number | null = null;
  let actualSource: PlannedActual['actualSource'] = null;
  if (reflection?.workedMinutes != null) {
    actualMinutes = reflection.workedMinutes;
    actualSource = 'tag';
  } else if (own.length > 0) {
    actualMinutes = own.reduce((s, x) => s + x.minutes, 0);
    actualSource = 'pakete';
  }
  const lines: string[] = [];
  if (rows.length > 0) lines.push(`Geplant: ${minutesText(plannedMinutes)}`);
  if (actualMinutes !== null) lines.push(`Gearbeitet: ungefähr ${minutesText(actualMinutes)}`);
  return {
    date: view.date,
    plannedMinutes,
    plannedCount: rows.length,
    actualMinutes,
    actualSource,
    differenceMinutes: actualMinutes !== null && rows.length > 0 ? actualMinutes - plannedMinutes : null,
    rows,
    lines,
    note: PLAN_ACTUAL_NOTE,
  };
}
