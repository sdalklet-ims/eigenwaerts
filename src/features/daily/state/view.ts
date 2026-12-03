// Abbildung der Tageslogik (LoadedDay, OpenItem, DailyReflection) auf die View-Modelle der
// Präsentationskomponenten. Rein, ohne Datenbank und ohne Uhr. Alle Texte stammen aus
// logic/texts bzw. logic/reflection; nichts wird erfunden (keine Uhrzeit, keine Dauer).

import type { DailyReflection } from '../../../types';
import type { DayItemKind, DayItemView, DayProgressLine, OpenItemView, ReflectionSummaryItem } from '../components';
import {
  DAILY_REFLECTION_QUESTIONS,
  DAY_VIEW_TEXTS,
  effectiveSatisfaction,
  normalizeDailyReflection,
  refKey,
  type DailyQuestionId,
  type DayEntryItem,
  type DayPackageItem,
  type DayTimelineItem,
  type ItemRef,
  type OpenItem,
  type ProgressLine,
} from '../logic';
import { ratingToSmiley } from '../../profile/logic/rating';

export const timeRange = (start: string, end: string): string => `${start}–${end}`;

/** Schluessel eines Pakets in der Tagesansicht (Ref statt Eintrags-ID, damit Abhaken das Paket trifft). */
export const itemKey = refKey;

/** Gegenstueck zu refKey. */
export function parseItemKey(key: string): ItemRef | null {
  const i = key.indexOf(':');
  if (i < 0) return null;
  const type = key.slice(0, i);
  const id = key.slice(i + 1);
  if ((type !== 'assignmentPackage' && type !== 'examLearningPackage') || id === '') return null;
  return { type, id };
}

function entryKind(e: DayEntryItem): DayItemKind {
  switch (e.category) {
    case 'schule':
      return 'schule';
    case 'freizeit':
      return 'freizeit';
    case 'lernzeit':
      return 'lernen';
    default:
      return 'fest';
  }
}

function packageView(p: DayPackageItem): DayItemView {
  return {
    id: itemKey(p.ref),
    kind: p.category === 'lernpaket' ? 'lernen' : 'aufgabe',
    title: p.title,
    timeLabel: timeRange(p.startTime, p.endTime),
    subjectColorVar: p.colorVar,
    subject: p.subjectName,
    status: p.status,
    ...(p.required === null ? {} : { required: p.required }),
    plannedMinutes: p.plannedMinutes,
  };
}

function entryView(e: DayEntryItem): DayItemView {
  return { id: `eintrag:${e.id}`, kind: entryKind(e), title: e.title, timeLabel: timeRange(e.startTime, e.endTime) };
}

function childView(c: DayPackageItem | DayEntryItem): DayItemView {
  return c.type === 'paket' ? packageView(c) : entryView(c);
}

/** Zeitleiste der obersten Ebene; Hort-Kinder eingerueckt. Klassenarbeiten nur mit bekannter Uhrzeit. */
export function timelineViews(items: readonly DayTimelineItem[]): DayItemView[] {
  return items.map((item): DayItemView => {
    switch (item.type) {
      case 'paket':
        return packageView(item);
      case 'eintrag':
        return entryView(item);
      case 'hort':
        return {
          id: `hort:${item.id}`,
          kind: 'hort',
          title: item.title,
          timeLabel: timeRange(item.startTime, item.endTime),
          nested: item.children.map(childView),
        };
      case 'zeitmarke':
        // Nur der Beginn, keine Dauer (die steht nicht im Plan).
        return { id: `arbeit:${item.examId}`, kind: 'pruefung', title: item.title, timeLabel: item.time, symbol: '📝' };
    }
  });
}

export function progressViews(lines: readonly ProgressLine[]): DayProgressLine[] {
  return lines.map((l, i) => ({ id: `${l.kind}-${l.subject ?? i}`, text: l.text, status: l.symbol === '✓' ? 'geschafft' : 'offen' }));
}

export function openItemView(item: OpenItem): OpenItemView {
  return {
    id: itemKey(item.ref),
    title: item.title,
    subject: item.subjectName,
    subjectColorVar: item.colorVar,
    required: item.required === true,
    whenLabel: item.plannedText,
    deadlineNote: item.deadlineNote,
    canReturnToUnplanned: item.options.some((o) => o.action === 'unschedule'),
  };
}

/** „Uhrzeit noch unbekannt“ fuer Klassenarbeiten ohne Uhrzeit (Tageshinweis). */
export const EXAM_TIME_UNKNOWN = DAY_VIEW_TEXTS.examTimeUnknown;

// ------------------------------------------------------------------ Reflexion

const Q = DAILY_REFLECTION_QUESTIONS;

function optionLabel(options: readonly { id: string; label: string }[], id: string | null | undefined): string | null {
  if (!id) return null;
  return options.find((o) => o.id === id)?.label ?? null;
}

function minutesText(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `ungefähr ${r} Min`;
  return r === 0 ? `ungefähr ${h} Std` : `ungefähr ${h} Std ${r} Min`;
}

/** Antwort einer Frage als Text (null = nicht beantwortet). Nur eigene Antworten, keine Wertung. */
export function answerLabel(id: DailyQuestionId, raw: DailyReflection): { text: string; symbol?: string } | null {
  const r = normalizeDailyReflection(raw);
  switch (id) {
    case 'satisfaction': {
      const s = ratingToSmiley(effectiveSatisfaction(r));
      const opt = s ? Q.satisfaction.options.find((o) => o.id === s.id) : undefined;
      return opt ? { text: opt.label, symbol: opt.emoji } : null;
    }
    case 'difficulty':
    case 'planWorked':
    case 'helpNeeded':
    case 'location':
    case 'tomorrowDifferent': {
      const text = optionLabel(Q[id].options, r[id]);
      if (!text) return null;
      if (id === 'tomorrowDifferent' && r.tomorrowDifferent === 'etwas-anderes' && r.tomorrowOtherText) {
        return { text: `${text}: „${r.tomorrowOtherText}“` };
      }
      return { text };
    }
    case 'helpedOptions': {
      if (r.helpedOptions.length === 0) return null;
      const text = r.helpedOptions
        .map((h) => {
          const label = optionLabel(Q.helpedOptions.options, h) ?? h;
          return h === 'etwas-anderes' && r.helpedOtherText ? `${label}: „${r.helpedOtherText}“` : label;
        })
        .join(', ');
      return { text };
    }
    case 'workedMinutes':
      return r.workedMinutes === null ? null : { text: minutesText(r.workedMinutes) };
  }
}

/** Zusammenfassung: nur beantwortete Fragen in Anzeigereihenfolge. */
export function summaryItems(reflection: DailyReflection | null, order: readonly DailyQuestionId[]): ReflectionSummaryItem[] {
  if (!reflection) return [];
  const out: ReflectionSummaryItem[] = [];
  // Auch ein frueher gegebener Lernort bleibt sichtbar, wenn die Frage heute nicht dran ist.
  const ids = order.includes('location') || !reflection.location ? order : [...order, 'location' as const];
  for (const id of ids) {
    const a = answerLabel(id, reflection);
    if (a) out.push({ id, label: Q[id].text, valueLabel: a.text, ...(a.symbol ? { symbol: a.symbol } : {}) });
  }
  return out;
}
