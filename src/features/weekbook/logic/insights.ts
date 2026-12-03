// „Meine Entdeckungen“ (Produktkonzept §20), rein und deterministisch („jetzt“ wird uebergeben).
//
// - Regelbasiert und vorsichtig: eine Regel schlaegt nur etwas vor, wenn es genug eigene
//   Angaben gibt: mindestens INSIGHT_MIN_SOURCES Angaben aus mindestens INSIGHT_MIN_WEEKS
//   verschiedenen Wochen innerhalb der letzten INSIGHT_LOOKBACK_DAYS Tage.
//   Keine Daten → keine Aussage. Nur Beobachtungen („mehrmals erzählt“), keine Eigenschaften,
//   keine Diagnosen. Quellen sind Verweise auf die Reflexionen (InsightSource).
// - Gelegentlich: hoechstens INSIGHT_MAX_OPEN offener Vorschlag, mindestens
//   INSIGHT_MIN_DAYS_BETWEEN Tage zwischen zwei Vorschlaegen.
// - Abgelehnt oder geloescht: dieselbe Regel fruehestens nach INSIGHT_RULE_PAUSE_DAYS Tagen
//   und nur mit neuen Angaben (nach der Entscheidung) wieder. Bestaetigte/geaenderte
//   Entdeckungen einer Regel werden nicht doppelt vorgeschlagen.
// - Das Kind kann bestaetigen, aendern (eigener Text), ablehnen, loeschen und eigene
//   Entdeckungen aufschreiben (source 'selbst').

import {
  SCHEMA_VERSIONS,
  type DailyReflection,
  type ExamReflection,
  type Id,
  type InsightRuleMemo,
  type InsightSource,
  type InsightStatus,
  type IsoDate,
  type IsoDateTime,
  type PersonalInsight,
  type WeekId,
  type WeeklyReflection,
} from '../../../types';
import { addDays, daysBetween, isoWeekIdOf, mondayOfWeek } from '../../../utils/dates';
import { INSIGHT_MESSAGES, INSIGHT_RULE_TEXTS } from './texts';

export const INSIGHT_MIN_SOURCES = 3;
export const INSIGHT_MIN_WEEKS = 2;
export const INSIGHT_LOOKBACK_DAYS = 84;
export const INSIGHT_MIN_DAYS_BETWEEN = 14;
export const INSIGHT_RULE_PAUSE_DAYS = 56;
export const INSIGHT_MAX_OPEN = 1;
export const INSIGHT_TEXT_MAX = 200;

export type InsightRuleId = keyof typeof INSIGHT_RULE_TEXTS;

export interface InsightRule {
  id: InsightRuleId;
  text: string;
  daily?: (r: DailyReflection) => boolean;
  exam?: (r: ExamReflection) => boolean;
  weekly?: (r: WeeklyReflection) => boolean;
}

const helped = (r: DailyReflection, id: NonNullable<DailyReflection['helpedOptions']>[number]) => (r.helpedOptions ?? []).includes(id);
const examHelped = (r: ExamReflection, id: NonNullable<ExamReflection['helpedOptions']>[number]) => (r.helpedOptions ?? []).includes(id);

/** Alle Regeln in fester Reihenfolge (bei mehreren passenden gewinnt die erste). */
export const INSIGHT_RULES: readonly InsightRule[] = [
  {
    id: 'pausen-geholfen',
    text: INSIGHT_RULE_TEXTS['pausen-geholfen'],
    daily: (r) => helped(r, 'pause'),
    exam: (r) => examHelped(r, 'pausen'),
  },
  {
    id: 'eigener-plan-geholfen',
    text: INSIGHT_RULE_TEXTS['eigener-plan-geholfen'],
    daily: (r) => helped(r, 'mein-plan'),
    exam: (r) => r.planHelped === 'ja' || examHelped(r, 'lernplan'),
  },
  {
    id: 'kleine-pakete',
    text: INSIGHT_RULE_TEXTS['kleine-pakete'],
    daily: (r) => helped(r, 'kleine-aufgaben') || r.tomorrowDifferent === 'kleinere-pakete',
    exam: (r) => examHelped(r, 'kleine-pakete'),
    weekly: (r) => (r.nextWeekOptions ?? []).includes('kleinere-pakete'),
  },
  { id: 'ruhe-geholfen', text: INSIGHT_RULE_TEXTS['ruhe-geholfen'], daily: (r) => helped(r, 'ruhe') },
  { id: 'bewegung-geholfen', text: INSIGHT_RULE_TEXTS['bewegung-geholfen'], daily: (r) => helped(r, 'bewegung') },
  { id: 'nachfragen-geholfen', text: INSIGHT_RULE_TEXTS['nachfragen-geholfen'], daily: (r) => helped(r, 'nachfragen') },
];

export function isInsightRuleId(value: unknown): value is InsightRuleId {
  return typeof value === 'string' && INSIGHT_RULES.some((r) => r.id === value);
}

// ------------------------------------------------------------------ Belege

export interface InsightEvidence {
  source: Exclude<InsightSource, { type: 'selbst' }>;
  date: IsoDate;
  weekId: WeekId;
}

export interface InsightGenerationInput {
  dailyReflections: readonly DailyReflection[];
  examReflections: readonly ExamReflection[];
  weeklyReflections: readonly WeeklyReflection[];
  insights: readonly PersonalInsight[];
  memos: readonly InsightRuleMemo[];
  /** Jetzt (Zeitstempel). */
  now: IsoDateTime;
  /** Heutiges lokales Datum; Standard: Datum aus now. */
  today?: IsoDate;
}

/** Belege einer Regel im Zeitraum [from, to] (einschliesslich), nach Datum sortiert. */
export function collectEvidence(
  rule: InsightRule,
  input: Pick<InsightGenerationInput, 'dailyReflections' | 'examReflections' | 'weeklyReflections'>,
  from: IsoDate,
  to: IsoDate,
): InsightEvidence[] {
  const out: InsightEvidence[] = [];
  const push = (source: InsightEvidence['source'], date: IsoDate | null) => {
    const weekId = date ? isoWeekIdOf(date) : null;
    if (date && weekId && date >= from && date <= to) out.push({ source, date, weekId });
  };
  if (rule.daily) for (const r of input.dailyReflections) if (rule.daily(r)) push({ type: 'dailyReflection', id: r.id }, r.date);
  if (rule.exam) for (const r of input.examReflections) if (rule.exam(r)) push({ type: 'examReflection', id: r.id }, r.date);
  if (rule.weekly) for (const r of input.weeklyReflections) if (rule.weekly(r)) push({ type: 'weeklyReflection', id: r.id }, mondayOfWeek(r.weekId));
  const seen = new Set<string>();
  return out
    .filter((e) => {
      const key = `${e.source.type}:${e.source.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.source.id.localeCompare(b.source.id));
}

/** Reichen die Belege (Mindestmengen)? */
export function hasEnoughEvidence(evidence: readonly InsightEvidence[]): boolean {
  return evidence.length >= INSIGHT_MIN_SOURCES && new Set(evidence.map((e) => e.weekId)).size >= INSIGHT_MIN_WEEKS;
}

export interface InsightSuggestion {
  ruleId: InsightRuleId;
  text: string;
  sources: InsightSource[];
  evidenceCount: number;
  weekCount: number;
}

const dateOf = (t: IsoDateTime): IsoDate => t.slice(0, 10);

/** Datum des letzten Vorschlags (Merkzettel und vorhandene Regel-Entdeckungen), null = nie. */
export function lastSuggestionDate(insights: readonly PersonalInsight[], memos: readonly InsightRuleMemo[]): IsoDate | null {
  const dates = [
    ...memos.map((m) => dateOf(m.lastSuggestedAt)),
    ...insights.filter((i) => i.ruleId !== null).map((i) => dateOf(i.createdAt)),
  ].sort();
  return dates[dates.length - 1] ?? null;
}

/**
 * Hoechstens ein neuer Vorschlag (rein, deterministisch). Leere Liste, wenn schon ein
 * Vorschlag offen ist, der letzte Vorschlag zu kurz her ist oder keine Regel genug eigene
 * Angaben hat.
 */
export function generateInsightSuggestions(input: InsightGenerationInput): InsightSuggestion[] {
  const today = input.today ?? dateOf(input.now);
  const open = input.insights.filter((i) => i.status === 'vorgeschlagen').length;
  if (open >= INSIGHT_MAX_OPEN) return [];
  const last = lastSuggestionDate(input.insights, input.memos);
  if (last !== null && (daysBetween(last, today) ?? 0) < INSIGHT_MIN_DAYS_BETWEEN) return [];
  const windowFrom = addDays(today, -INSIGHT_LOOKBACK_DAYS) ?? today;

  for (const rule of INSIGHT_RULES) {
    const existing = input.insights.filter((i) => i.ruleId === rule.id);
    if (existing.some((i) => i.status !== 'abgelehnt')) continue;
    // Zuletzt abgelehnt/geloescht: Pause und nur neue Angaben.
    const closedDates = [
      ...existing.filter((i) => i.status === 'abgelehnt').map((i) => dateOf(i.decidedAt ?? i.updatedAt)),
      ...input.memos.filter((m) => m.ruleId === rule.id && m.closedAt !== null).map((m) => dateOf(m.closedAt as IsoDateTime)),
    ].sort();
    const closed = closedDates[closedDates.length - 1] ?? null;
    let from = windowFrom;
    if (closed !== null) {
      if ((daysBetween(closed, today) ?? 0) < INSIGHT_RULE_PAUSE_DAYS) continue;
      const afterClosed = addDays(closed, 1) ?? closed;
      if (afterClosed > from) from = afterClosed;
    }
    const evidence = collectEvidence(rule, input, from, today);
    if (!hasEnoughEvidence(evidence)) continue;
    return [
      {
        ruleId: rule.id,
        text: rule.text,
        sources: evidence.map((e) => e.source),
        evidenceCount: evidence.length,
        weekCount: new Set(evidence.map((e) => e.weekId)).size,
      },
    ];
  }
  return [];
}

// ------------------------------------------------------------------ Datensaetze und Entscheidungen

export function createSuggestedInsight(s: InsightSuggestion, id: Id, now: IsoDateTime): PersonalInsight {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.personalInsight,
    createdAt: now,
    updatedAt: now,
    text: s.text,
    ruleId: s.ruleId,
    sources: s.sources.map((x) => ({ ...x })),
    status: 'vorgeschlagen',
    decidedAt: null,
  };
}

export type InsightTextResult = { ok: true; text: string } | { ok: false; message: string };

export function cleanInsightText(text: unknown): InsightTextResult {
  const clean = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  if (clean === '') return { ok: false, message: INSIGHT_MESSAGES.empty };
  if (clean.length > INSIGHT_TEXT_MAX) return { ok: false, message: INSIGHT_MESSAGES.tooLong(INSIGHT_TEXT_MAX) };
  return { ok: true, text: clean };
}

export function createOwnInsight(text: string, id: Id, now: IsoDateTime): { ok: true; insight: PersonalInsight } | { ok: false; message: string } {
  const t = cleanInsightText(text);
  if (!t.ok) return t;
  return {
    ok: true,
    insight: {
      id,
      schemaVersion: SCHEMA_VERSIONS.personalInsight,
      createdAt: now,
      updatedAt: now,
      text: t.text,
      ruleId: null,
      sources: [{ type: 'selbst' }],
      status: 'bestaetigt',
      decidedAt: now,
    },
  };
}

export type InsightDecision = Extract<InsightStatus, 'bestaetigt' | 'abgelehnt'>;
export type InsightChangeResult = { ok: true; insight: PersonalInsight; changed: boolean } | { ok: false; message: string };

/** Bestaetigen oder ablehnen – nur fuer offene Vorschlaege. Gleiche Entscheidung erneut: unveraendert. */
export function applyInsightDecision(insight: PersonalInsight, decision: InsightDecision, now: IsoDateTime): InsightChangeResult {
  if (insight.status === decision) return { ok: true, insight, changed: false };
  if (insight.status !== 'vorgeschlagen') return { ok: false, message: INSIGHT_MESSAGES.notOpen };
  return { ok: true, insight: { ...insight, status: decision, decidedAt: now, updatedAt: now }, changed: true };
}

/**
 * Eigener Text: ein Vorschlag oder eine Regel-Entdeckung wird 'geaendert' (gilt damit als
 * angenommen); eine selbst aufgeschriebene bleibt 'bestaetigt'. Abgelehnte sind nicht aenderbar.
 */
export function applyInsightEdit(insight: PersonalInsight, text: string, now: IsoDateTime): InsightChangeResult {
  if (insight.status === 'abgelehnt') return { ok: false, message: INSIGHT_MESSAGES.notOpen };
  const t = cleanInsightText(text);
  if (!t.ok) return t;
  const status: InsightStatus = insight.ruleId === null ? 'bestaetigt' : 'geaendert';
  if (t.text === insight.text && status === insight.status) return { ok: true, insight, changed: false };
  return { ok: true, insight: { ...insight, text: t.text, status, decidedAt: now, updatedAt: now }, changed: true };
}

/** Merkzettel einer Regel aktualisieren (neue Liste, feste Reihenfolge nach ruleId). */
export function updateRuleMemo(
  memos: readonly InsightRuleMemo[],
  ruleId: string,
  change: { suggestedAt?: IsoDateTime; closedAt?: IsoDateTime | null },
): InsightRuleMemo[] {
  const current = memos.find((m) => m.ruleId === ruleId);
  const next: InsightRuleMemo = {
    ruleId,
    lastSuggestedAt: change.suggestedAt ?? current?.lastSuggestedAt ?? change.closedAt ?? '',
    closedAt: change.closedAt !== undefined ? change.closedAt : change.suggestedAt ? null : current?.closedAt ?? null,
  };
  return [...memos.filter((m) => m.ruleId !== ruleId), next].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
}

// ------------------------------------------------------------------ Liste

export interface InsightList {
  /** Offener Vorschlag (hoechstens einer wird angezeigt). */
  suggestion: PersonalInsight | null;
  /** Bestaetigte, geaenderte und eigene Entdeckungen, neueste zuerst. Abgelehnte nie. */
  mine: PersonalInsight[];
}

export function buildInsightList(insights: readonly PersonalInsight[]): InsightList {
  const byNewest = (a: PersonalInsight, b: PersonalInsight) =>
    (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt) || b.id.localeCompare(a.id);
  const open = insights.filter((i) => i.status === 'vorgeschlagen').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return {
    suggestion: open[0] ?? null,
    mine: insights.filter((i) => i.status === 'bestaetigt' || i.status === 'geaendert').sort(byNewest),
  };
}
