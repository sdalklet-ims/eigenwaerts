// Abbildung der Wochenbuch-Logik (WeekbookWeek, WeekReview, Entdeckungen, Entwicklung) auf
// die View-Modelle der Präsentationskomponenten. Rein: keine Datenbank, keine Uhr.
// Alle Texte stammen aus logic/texts (bzw. den Tagesreflexions-Texten); nichts wird erfunden –
// keine Uhrzeit, keine Dauer, keine Wertung, keine Prozent.

import type {
  DailyReflection,
  EventKind,
  PackageStatus,
  PersonalInsight,
  Rating,
  WeeklyNextWeekOption,
  WeeklyReflection,
} from '../../../types';
import { DAILY_REFLECTION_ORDER } from '../../daily/logic';
import { summaryItems } from '../../daily/state/view';
import { ratingToSmiley, smileyToRating, type SmileyId } from '../../profile/logic/rating';
import type {
  InsightView,
  MiniCalendarBlock,
  MiniCalendarView,
  MultiChoiceOption,
  MultiChoiceValue,
  ProgressDimensionView,
  ReflectionAnswerView,
  SmileyValue,
  WeekBlockKind,
  WeekCardView,
  WeekItemStatus,
  WeekSummaryView,
  WeekTaskView,
} from '../components/types';
import {
  NEXT_WEEK_OPTION_IDS,
  NEXT_WEEK_OPTION_LABELS,
  REVIEW_UI_TEXTS,
  WEEKBOOK_TEXTS,
  WEEKBOOK_UI_TEXTS,
  WEEKLY_REFLECTION_QUESTIONS,
  dueDateText,
  effectiveWeeklySatisfaction,
  examWhenText,
  normalizeWeeklyReflection,
  packageMinutesText,
  packageWhenText,
  toggleNextWeekOption,
  type DevelopmentAnswer,
  type DevelopmentView,
  type MiniBlock,
  type MiniDay,
  type WeekReview,
  type WeekbookAssignment,
  type WeekbookExam,
  type WeekbookPackage,
  type WeekbookSummary,
  type WeeklySmileyOption,
} from '../logic';

// ------------------------------------------------------------------ Hilfen

export function timeToMinutes(time: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

/** Stand eines Pakets bzw. einer Aufgabe für die Anzeige (Symbol + Text). */
export function itemStatus(status: PackageStatus): WeekItemStatus {
  return status;
}

/** Stand einer Aufgabe aus ihren Paketen: alle geschafft → geschafft, eines begonnen → angefangen. */
export function assignmentStatus(packages: readonly Pick<WeekbookPackage, 'status'>[]): WeekItemStatus {
  if (packages.length > 0 && packages.every((p) => p.status === 'geschafft')) return 'geschafft';
  if (packages.some((p) => p.status !== 'offen')) return 'angefangen';
  return 'offen';
}

// ------------------------------------------------------------------ Wochenminiatur

/** Art eines Termins in der Miniatur (nur Darstellung). */
export function eventBlockKind(kind: EventKind): WeekBlockKind {
  switch (kind) {
    case 'schule':
      return 'schule';
    case 'hort':
      return 'hort';
    case 'aufgabe':
      return 'aufgabe';
    case 'lernen':
      return 'lernen';
    case 'spielen':
    case 'freizeit':
      return 'freizeit';
    case 'sport':
    case 'tanzen':
      return 'fest';
    case 'sonstiges':
      return 'persoenlich';
  }
}

function miniBlockKind(b: MiniBlock): WeekBlockKind {
  if (b.type === 'hort') return 'hort';
  if (b.type === 'paket') return b.category === 'lernpaket' ? 'lernen' : 'aufgabe';
  return eventBlockKind(b.kind);
}

/** Höhe einer Klassenarbeits-Marke (nur der Beginn ist bekannt, die Dauer nicht). */
export const EXAM_MARK_MINUTES = 15;
const DEFAULT_FROM = 7 * 60;
const DEFAULT_TO = 18 * 60;
const MIN_SPAN = 4 * 60;

/**
 * Miniatur einer Woche: Mo–Fr immer, Sa/So nur mit Einträgen. Klassenarbeiten nur mit
 * bekannter Uhrzeit (als kurze Marke ab Beginn), sonst gar nicht – nie mit erfundener Zeit.
 */
export function miniCalendarView(days: readonly MiniDay[]): MiniCalendarView {
  const hasContent = (d: MiniDay | undefined) => !!d && (d.blocks.length > 0 || d.exams.some((e) => e.time !== null));
  const sorted = [...days].sort((a, b) => a.weekday - b.weekday);
  const weekend = hasContent(sorted.find((d) => d.weekday === 7)) ? 7 : hasContent(sorted.find((d) => d.weekday === 6)) ? 6 : 5;
  const shown = sorted.filter((d) => d.weekday <= weekend);
  const blocks: MiniCalendarBlock[] = [];
  shown.forEach((day, column) => {
    for (const b of day.blocks) {
      const start = timeToMinutes(b.startTime);
      const end = Math.max(start, timeToMinutes(b.endTime));
      const kind = miniBlockKind(b);
      blocks.push({
        id: b.id,
        column,
        startMinute: start,
        endMinute: end,
        kind,
        ...(b.type === 'paket' && b.colorVar ? { colorVar: b.colorVar } : {}),
        ...(b.type === 'paket' && b.status === 'geschafft' ? { done: true } : {}),
      });
    }
    for (const e of day.exams) {
      if (e.time === null) continue;
      const start = timeToMinutes(e.time);
      blocks.push({ id: `arbeit:${e.id}`, column, startMinute: start, endMinute: start + EXAM_MARK_MINUTES, kind: 'pruefung' });
    }
  });
  let from = DEFAULT_FROM;
  let to = DEFAULT_TO;
  if (blocks.length > 0) {
    from = Math.floor(Math.min(...blocks.map((b) => b.startMinute)) / 60) * 60;
    to = Math.ceil(Math.max(...blocks.map((b) => b.endMinute)) / 60) * 60;
    if (to - from < MIN_SPAN) to = Math.min(24 * 60, from + MIN_SPAN);
    if (to - from < MIN_SPAN) from = Math.max(0, to - MIN_SPAN);
  }
  return { dayLabels: shown.map((d) => d.label), fromMinute: from, toMinute: to, blocks };
}

/** Leere Miniatur Mo–Fr (solange die Woche noch geladen wird). */
export function emptyMiniCalendar(): MiniCalendarView {
  return { dayLabels: ['Mo', 'Di', 'Mi', 'Do', 'Fr'], fromMinute: DEFAULT_FROM, toMinute: DEFAULT_TO, blocks: [] };
}

// ------------------------------------------------------------------ Wochenliste

export function weekCardView(summary: WeekbookSummary, days: readonly MiniDay[] | null): WeekCardView {
  return {
    id: summary.weekId,
    title: summary.title,
    lines: summary.lines,
    hasReflection: summary.hasWeeklyReflection,
    calendar: days ? miniCalendarView(days) : emptyMiniCalendar(),
    ...(summary.status === 'laufend' ? { note: WEEKBOOK_TEXTS.running } : {}),
  };
}

// ------------------------------------------------------------------ Wochenrückblick

export interface ReviewView {
  summary: WeekSummaryView;
  /** Sachliche Zeilen (Pflicht/freiwillig getrennt) aus der Logik. */
  lines: string[];
  hasData: boolean;
  /** Geplant und angegeben, getrennt; leer ohne Zeiten. */
  timeLines: string[];
  timeNote: string | null;
  plannedLocationLines: string[];
  reportedLocationLines: string[];
}

/**
 * Rückblick → Zusammenfassung. Fächer mit Farbe (colorOf, Standard Himmelblau), Tage mit
 * geschafften Paketen (Sa/So nur mit eingeplanten Paketen). Zeiten und Lernorte stehen als
 * getrennte Zeilen der Logik, damit geplant und angegeben nie verrechnet werden.
 */
export function reviewView(review: WeekReview, colorOf: (subject: string) => string | undefined = () => undefined): ReviewView {
  const p = review.progress;
  const subjects = review.subjects.map((s) => {
    const color = colorOf(s.subject);
    return {
      id: s.subject,
      subject: s.subject,
      ...(color ? { subjectColorVar: color } : {}),
      done: s.required.done + s.optional.done,
      total: s.required.total + s.optional.total,
    };
  });
  const days = review.days.filter((d) => d.weekday <= 5 || d.plannedPackages > 0);
  const anyPlanned = review.days.some((d) => d.plannedPackages > 0);
  const timeLines = review.time.plannedCount > 0 || review.time.reportedMinutes !== null ? review.time.lines : [];
  return {
    summary: {
      requiredDone: p.requiredAssignments.done,
      requiredTotal: p.requiredAssignments.total,
      optionalDone: p.optionalAssignments.done,
      subjects,
      dayCounts: anyPlanned ? days.map((d) => ({ label: d.label, count: d.donePackages })) : [],
    },
    lines: p.lines,
    hasData: review.hasData,
    timeLines,
    timeNote: timeLines.length > 0 ? review.time.note : null,
    plannedLocationLines: review.locations?.plannedLines ?? [],
    reportedLocationLines: review.locations?.reportedLines ?? [],
  };
}

// ------------------------------------------------------------------ Aufgaben und Arbeiten

function packageView(p: WeekbookPackage): NonNullable<WeekTaskView['packages']>[number] {
  const detail = [packageWhenText(p.scheduled), p.plannedMinutes !== null && p.scheduled === null ? packageMinutesText(p.plannedMinutes) : null]
    .filter((x): x is string => x !== null)
    .join(' · ');
  return { id: p.id, title: p.title, status: itemStatus(p.status), detail };
}

/** Ursprüngliche Aufgaben mit Paketen. Zurückgezogene bleiben sichtbar (mit Hinweis). */
export function assignmentTaskViews(assignments: readonly WeekbookAssignment[]): WeekTaskView[] {
  return assignments.map((a) => {
    const notes: string[] = [];
    if (a.withdrawn) notes.push(WEEKBOOK_UI_TEXTS.withdrawnNote);
    if (a.source === 'manual') notes.push(WEEKBOOK_UI_TEXTS.manualTask);
    return {
      id: a.id,
      title: a.description,
      subject: a.subjectName,
      subjectColorVar: a.colorVar,
      status: assignmentStatus(a.packages),
      required: a.required,
      ...(a.dueDate ? { dateLabel: dueDateText(a.dueDate) } : {}),
      ...(notes.length > 0 ? { notes } : {}),
      ...(a.packages.length > 0 ? { packages: a.packages.map(packageView) } : {}),
    };
  });
}

export interface ExamView {
  id: string;
  title: string;
  subject: string;
  when: string;
  topics: string[];
  withdrawn: boolean;
  hasReflection: boolean;
  packages: WeekTaskView[];
}

export function examViews(exams: readonly WeekbookExam[]): ExamView[] {
  return exams.map((e) => ({
    id: e.id,
    title: e.title,
    subject: e.subjectName,
    when: examWhenText(e.date, e.time),
    topics: e.topics,
    withdrawn: e.withdrawn,
    hasReflection: e.reflection !== null,
    packages: e.learningPackages.map((p) => {
      const v = packageView(p);
      return { id: v.id, title: v.title, status: v.status, ...(v.detail ? { dateLabel: v.detail } : {}) };
    }),
  }));
}

// ------------------------------------------------------------------ Reflexionen

/** Antworten einer Tagesreflexion (nur beantwortete Fragen). */
export function dailyAnswerViews(reflection: DailyReflection): ReflectionAnswerView[] {
  return summaryItems(reflection, DAILY_REFLECTION_ORDER).map((i) => ({
    id: i.id,
    question: i.label,
    answer: i.symbol ? `${i.symbol} ${i.valueLabel}` : i.valueLabel,
  }));
}

function smileyAnswer(options: readonly WeeklySmileyOption[], value: Rating | null | undefined): string | null {
  const s = ratingToSmiley(value);
  const o = s ? options.find((x) => x.id === s.id) : undefined;
  return o ? `${o.emoji} ${o.label}` : null;
}

/** Antwort auf „Was möchtest du nächste Woche anders machen?“ (null = nicht beantwortet). */
export function nextWeekAnswer(options: readonly WeeklyNextWeekOption[], own: string | null | undefined): string | null {
  const parts = options.filter((o) => NEXT_WEEK_OPTION_IDS.includes(o)).map((o) => NEXT_WEEK_OPTION_LABELS[o]);
  const text = (own ?? '').trim();
  if (text !== '') parts.push(`„${text}“`);
  return parts.length > 0 ? parts.join(', ') : null;
}

/** Die vier Fragen der Wochenreflexion mit Antwort (unbeantwortete mit null). */
export function weeklyAnswerViews(raw: WeeklyReflection | null): ReflectionAnswerView[] {
  if (!raw) return [];
  const r = normalizeWeeklyReflection(raw);
  const Q = WEEKLY_REFLECTION_QUESTIONS;
  return [
    { id: 'satisfaction', question: Q.satisfaction.text, answer: smileyAnswer(Q.satisfaction.options, effectiveWeeklySatisfaction(r)) },
    { id: 'freeTime', question: Q.freeTime.text, answer: smileyAnswer(Q.freeTime.options, r.freeTime) },
    { id: 'splitting', question: Q.splitting.text, answer: smileyAnswer(Q.splitting.options, r.splitting) },
    { id: 'nextWeek', question: Q.nextWeek.text, answer: nextWeekAnswer(r.nextWeekOptions, r.nextWeekOwn ?? r.nextWeekIdea) },
  ];
}

// ------------------------------------------------------------------ Smileys (Rating ↔ Auswahl)

const SMILEY_VALUE: Readonly<Record<SmileyId, SmileyValue>> = { 'nicht-so': 'eher-nicht', okay: 'geht-so', sehr: 'ja' };
const SMILEY_ID: Readonly<Record<SmileyValue, SmileyId>> = { 'eher-nicht': 'nicht-so', 'geht-so': 'okay', ja: 'sehr' };

export function ratingToSmileyValue(value: Rating | null | undefined): SmileyValue | null {
  const s = ratingToSmiley(value);
  return s ? SMILEY_VALUE[s.id] : null;
}

export function smileyValueToRating(value: SmileyValue): Rating {
  return smileyToRating(SMILEY_ID[value]);
}

/** Smiley-Optionen einer Frage mit ihren eigenen Beschriftungen. */
export function smileyChoiceOptions(options: readonly WeeklySmileyOption[]): Array<{ value: SmileyValue; symbol: string; label: string }> {
  return options.map((o) => ({ value: SMILEY_VALUE[o.id], symbol: o.emoji, label: o.label }));
}

// ------------------------------------------------------------------ Mehrfachauswahl „nächste Woche“

/** Optionen der Liste (ohne „Das weiß ich noch nicht“, das hat die Liste selbst). */
export function nextWeekChoiceOptions(): MultiChoiceOption[] {
  const all: ReadonlyArray<{ id: WeeklyNextWeekOption; label: string }> = WEEKLY_REFLECTION_QUESTIONS.nextWeek.options;
  return all.filter((o) => o.id !== 'weiss-nicht').map((o) => ({ id: o.id, label: o.label }));
}

/** Gespeicherte Antwort → Wert der Liste. ownOpen: das Feld „Eigene Idee“ ist offen. */
export function nextWeekChoiceValue(options: readonly WeeklyNextWeekOption[], own: string | null, ownOpen: boolean): MultiChoiceValue {
  const unknown = options.includes('weiss-nicht');
  return {
    selectedIds: options.filter((o) => o !== 'weiss-nicht'),
    other: unknown ? null : ownOpen || (own ?? '') !== '' ? (own ?? '') : null,
    unknown,
  };
}

export interface NextWeekChange {
  options: WeeklyNextWeekOption[];
  /** null = „Eigene Idee“ abgewählt bzw. leer. */
  own: string | null;
  ownOpen: boolean;
  /** Was sich geändert hat (für das sofortige Speichern). */
  optionsChanged: boolean;
  ownChanged: boolean;
}

/**
 * Änderung der Liste → neue Auswahl nach den Regeln der Logik: „Alles ungefähr genauso“ und
 * „Das weiß ich noch nicht“ stehen nur allein (toggleNextWeekOption).
 */
export function applyNextWeekChange(
  current: readonly WeeklyNextWeekOption[],
  currentOwn: string | null,
  next: MultiChoiceValue,
): NextWeekChange {
  const before: WeeklyNextWeekOption[] = current.filter((o) => o !== 'weiss-nicht');
  let options: WeeklyNextWeekOption[] = [...current];
  if (next.unknown && !current.includes('weiss-nicht')) {
    options = ['weiss-nicht'];
  } else if (!next.unknown && current.includes('weiss-nicht') && next.selectedIds.length === 0) {
    options = [];
  } else {
    const added = next.selectedIds.find((id) => !before.includes(id as WeeklyNextWeekOption));
    const removed = before.find((id) => !next.selectedIds.includes(id));
    const toggled = (added ?? removed) as WeeklyNextWeekOption | undefined;
    if (toggled && NEXT_WEEK_OPTION_IDS.includes(toggled)) options = toggleNextWeekOption(current, toggled);
  }
  const unknown = options.includes('weiss-nicht');
  const ownOpen = !unknown && next.other !== null;
  const own = ownOpen ? next.other : null;
  const optionsChanged = options.length !== current.length || options.some((o, i) => current[i] !== o);
  const ownChanged = (own ?? '').trim() !== (currentOwn ?? '').trim();
  return { options, own, ownOpen, optionsChanged, ownChanged };
}

// ------------------------------------------------------------------ Entdeckungen

/** Entdeckung → Karte. Abgelehnte werden nie gezeigt (null). */
export function insightView(i: PersonalInsight): InsightView | null {
  if (i.status === 'abgelehnt') return null;
  return { id: i.id, text: i.text, status: i.status };
}

export function insightViews(list: readonly PersonalInsight[]): InsightView[] {
  return list.map(insightView).filter((v): v is InsightView => v !== null);
}

// ------------------------------------------------------------------ Entwicklung

export interface DevelopmentGroupView {
  id: string;
  title: string;
  dimensions: ProgressDimensionView[];
}

function answerRating(a: DevelopmentAnswer): { text: string } {
  return { text: `${a.emoji} ${a.label}` };
}

/**
 * Früher/heute je Gruppe – nur Fragen, die an zwei verschiedenen Tagen beantwortet wurden.
 * Antworten mit den Worten der Frage, Hinweis neutral aus der Logik (keine Richtung).
 */
export function developmentGroupViews(view: DevelopmentView): DevelopmentGroupView[] {
  return view.groups
    .map((g) => ({
      id: g.id,
      title: g.title,
      dimensions: g.rows
        .filter((r) => r.changed !== null && r.frueher !== null && r.heute !== null)
        .map((r) => ({
          id: r.key,
          label: r.question,
          start: r.frueher ? answerRating(r.frueher) : null,
          now: r.heute ? answerRating(r.heute) : null,
          ...(r.note ? { note: r.note } : {}),
        })),
    }))
    .filter((g) => g.dimensions.length > 0);
}

/** Hinweis für eine noch nicht angefangene Woche (Rückblick erst ab Montag). */
export const FUTURE_WEEK_TEXT = REVIEW_UI_TEXTS.future;
