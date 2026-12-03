// Langfristige Entwicklung (Produktkonzept §21), rein.
//
// - Nach etwa vier bis sechs Wochen werden einzelne Fragen aus dem Onboarding erneut
//   angeboten: fruehestens CHECK_IN_MIN_DAYS Tage nach dem letzten Lernprofil-Schnappschuss,
//   nach „Später“ fruehestens CHECK_IN_POSTPONE_DAYS Tage danach wieder. Nie erzwungen.
//   Ohne frueheren Schnappschuss wird nichts angeboten (keine Daten → keine Aussage; die
//   Fragen bleiben im Profil jederzeit erreichbar).
// - Fragen und Antworttexte stammen aus profile/logic/questions bzw. dem Onboarding
//   (SUBJECT_RATING) – nichts wird doppelt erfunden.
// - Gegenueberstellung früher/heute je Frage, gruppiert nach getrennten Dimensionen
//   (Interesse, Kompetenzerleben, Selbststaendigkeit, Aufgabenerledigung). Kein Score, keine
//   Summe, keine Richtung („besser/schlechter“), keine Schlussfolgerung auf schulische
//   Faehigkeiten. Nur: „Deine Einschätzung hat sich verändert.“ bzw. „… ist gleich geblieben.“

import type { Id, IsoDate, LearningProfileSnapshot, Rating, SelfAssessmentDimension, Subject } from '../../../types';
import { addDays } from '../../../utils/dates';
import { SUBJECT_RATING_LABELS, ratingToSmiley, type SmileyId } from '../../profile/logic/rating';
import { LEARNING_QUESTIONS, ONBOARDING_LEARNING_DIMENSIONS, learningAnswerOptions, type LearningAnswerOption } from '../../profile/logic/questions';
import { cleanAssessments, cleanSubjectAssessments, sortSnapshotsNewestFirst } from '../../profile/logic/history';
import { SUBJECT_RATING } from '../../onboarding/logic/content';
import { DEVELOPMENT_GROUP_TITLES, DEVELOPMENT_TEXTS } from './texts';

export const CHECK_IN_MIN_DAYS = 28;
export const CHECK_IN_POSTPONE_DAYS = 14;
/** Hoechstzahl der Fragen je Wiederholung („einzelne Fragen“). */
export const CHECK_IN_MAX_LEARNING_QUESTIONS = 3;
export const CHECK_IN_MAX_SUBJECT_QUESTIONS = 2;

// ------------------------------------------------------------------ Wann?

export type CheckInReason = 'faellig' | 'keine-daten' | 'zu-frueh' | 'zurueckgestellt';

export interface CheckInDue {
  due: boolean;
  reason: CheckInReason;
  /** Datum des letzten Schnappschusses (null = keiner). */
  lastDate: IsoDate | null;
  /** Fruehester Tag, an dem wieder gefragt wird (null = nie automatisch). */
  nextDate: IsoDate | null;
}

function laterOf(a: IsoDate | null, b: IsoDate | null): IsoDate | null {
  if (a === null) return b;
  if (b === null) return a;
  return a > b ? a : b;
}

/**
 * Faellig, wenn der letzte Schnappschuss mindestens CHECK_IN_MIN_DAYS Tage her ist und ein
 * „Später“ (nach dem letzten Schnappschuss) mindestens CHECK_IN_POSTPONE_DAYS Tage her ist.
 */
export function isLearningCheckInDue(input: {
  snapshots: readonly LearningProfileSnapshot[];
  postponedOn: IsoDate | null | undefined;
  today: IsoDate;
}): CheckInDue {
  const latest = sortSnapshotsNewestFirst(input.snapshots)[0];
  if (!latest) return { due: false, reason: 'keine-daten', lastDate: null, nextDate: null };
  const afterSnapshot = addDays(latest.date, CHECK_IN_MIN_DAYS);
  const postponed = input.postponedOn && input.postponedOn >= latest.date ? input.postponedOn : null;
  const afterPostpone = postponed ? addDays(postponed, CHECK_IN_POSTPONE_DAYS) : null;
  const nextDate = laterOf(afterSnapshot, afterPostpone);
  if (afterSnapshot === null || input.today < afterSnapshot) return { due: false, reason: 'zu-frueh', lastDate: latest.date, nextDate };
  if (afterPostpone !== null && input.today < afterPostpone) return { due: false, reason: 'zurueckgestellt', lastDate: latest.date, nextDate };
  return { due: true, reason: 'faellig', lastDate: latest.date, nextDate };
}

// ------------------------------------------------------------------ Welche Fragen?

export type CheckInQuestion =
  | { kind: 'lernen'; key: string; dimension: SelfAssessmentDimension; question: string; options: LearningAnswerOption[] }
  | {
      kind: 'fach';
      key: string;
      subjectId: Id;
      subjectName: string;
      question: string;
      options: Array<{ smiley: SmileyId; emoji: string; value: Rating; label: string }>;
    };

/** Drehende Auswahl (deterministisch): beginnt je Wiederholung an einer anderen Stelle. */
function rotate<T>(list: readonly T[], offset: number, count: number): T[] {
  if (list.length <= count) return [...list];
  return Array.from({ length: count }, (_, i) => list[(offset + i) % list.length] as T);
}

/**
 * Einzelne Fragen aus dem Onboarding fuer eine Wiederholung: hoechstens drei Lernfragen
 * (bevorzugt schon frueher beantwortete, damit ein Vergleich moeglich ist) und hoechstens
 * zwei Faecher, die frueher eingeschaetzt wurden (nicht archiviert). Die Auswahl dreht sich
 * mit der Zahl der Schnappschuesse, damit nicht immer dieselben Fragen kommen.
 */
export function learningCheckInQuestions(
  snapshots: readonly LearningProfileSnapshot[],
  subjects: readonly Pick<Subject, 'id' | 'name' | 'archived'>[],
): CheckInQuestion[] {
  const answeredDims = new Set(snapshots.flatMap((s) => cleanAssessments(s.assessments).map((a) => a.dimension)));
  const preferred = ONBOARDING_LEARNING_DIMENSIONS.filter((d) => answeredDims.has(d));
  const dims = preferred.length > 0 ? preferred : ONBOARDING_LEARNING_DIMENSIONS;
  const offset = snapshots.length;
  const learning: CheckInQuestion[] = rotate(dims, offset, CHECK_IN_MAX_LEARNING_QUESTIONS).map((dimension) => ({
    kind: 'lernen',
    key: `lernen:${dimension}`,
    dimension,
    question: LEARNING_QUESTIONS[dimension].question,
    options: learningAnswerOptions(dimension),
  }));
  const rated = new Set(snapshots.flatMap((s) => cleanSubjectAssessments(s.subjectAssessments).map((a) => a.subjectId)));
  const ratedSubjects = subjects
    .filter((s) => !s.archived && rated.has(s.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id));
  const subjectQuestions: CheckInQuestion[] = rotate(ratedSubjects, offset, CHECK_IN_MAX_SUBJECT_QUESTIONS).map((s) => ({
    kind: 'fach',
    key: `fach:${s.id}`,
    subjectId: s.id,
    subjectName: s.name,
    question: SUBJECT_RATING.question,
    options: SUBJECT_RATING.options.map((o) => ({ ...o })),
  }));
  return [...learning, ...subjectQuestions];
}

// ------------------------------------------------------------------ Frueher und heute

export type DevelopmentGroupId = keyof typeof DEVELOPMENT_GROUP_TITLES;

/** Zuordnung der Lernfragen zu getrennten Dimensionen (Faecher gehoeren zu „Interesse“). */
export const DIMENSION_GROUPS: Readonly<Record<SelfAssessmentDimension, DevelopmentGroupId>> = {
  'hausaufgaben-gern': 'interesse',
  einteilen: 'kompetenzerleben',
  'zeit-einschaetzen': 'kompetenzerleben',
  'alleine-arbeiten': 'selbststaendigkeit',
  anfangen: 'selbststaendigkeit',
  dranbleiben: 'aufgabenerledigung',
  ordnung: 'aufgabenerledigung',
  pausen: 'aufgabenerledigung',
  'hilfe-holen': 'aufgabenerledigung',
};

export const DEVELOPMENT_GROUP_ORDER: readonly DevelopmentGroupId[] = ['interesse', 'kompetenzerleben', 'selbststaendigkeit', 'aufgabenerledigung'];

export interface DevelopmentAnswer {
  value: Rating;
  emoji: string;
  label: string;
  date: IsoDate;
}

export interface DevelopmentRow {
  key: string;
  kind: 'lernen' | 'fach';
  dimension: SelfAssessmentDimension | null;
  subjectId: Id | null;
  /** Frage bzw. Fachname. */
  question: string;
  frueher: DevelopmentAnswer | null;
  heute: DevelopmentAnswer | null;
  /** null = kein Vergleich moeglich (nur eine Antwort). Sonst: andere Smiley-Antwort ja/nein. */
  changed: boolean | null;
  /** Neutraler Hinweis, null ohne Vergleich. */
  note: string | null;
}

export interface DevelopmentGroup {
  id: DevelopmentGroupId;
  title: string;
  rows: DevelopmentRow[];
}

export interface DevelopmentView {
  /** Gibt es mindestens eine Frage mit Antworten von zwei verschiedenen Tagen? */
  hasComparison: boolean;
  intro: string;
  emptyText: string;
  /** Nur Gruppen mit Zeilen; Zeilen nur fuer Fragen mit Antworten. */
  groups: DevelopmentGroup[];
}

interface Dated {
  value: Rating;
  date: IsoDate;
  snapshotId: Id;
}

/** Aelteste und neueste Antwort je Schluessel (nach Datum, dann Anlagezeit). */
function firstAndLast(snapshots: readonly LearningProfileSnapshot[], pick: (s: LearningProfileSnapshot) => Array<[string, Rating]>) {
  const oldestFirst = [...sortSnapshotsNewestFirst(snapshots)].reverse();
  const first = new Map<string, Dated>();
  const last = new Map<string, Dated>();
  for (const s of oldestFirst) {
    for (const [key, value] of pick(s)) {
      const d = { value, date: s.date, snapshotId: s.id };
      if (!first.has(key)) first.set(key, d);
      last.set(key, d);
    }
  }
  return { first, last };
}

function answerOf(d: Dated | undefined, label: (smiley: SmileyId) => string): DevelopmentAnswer | null {
  if (!d) return null;
  const smiley = ratingToSmiley(d.value);
  if (!smiley) return null;
  return { value: d.value, emoji: smiley.emoji, label: label(smiley.id), date: d.date };
}

function compareRow(first: Dated | undefined, last: Dated | undefined, label: (s: SmileyId) => string) {
  const comparable = first !== undefined && last !== undefined && first.snapshotId !== last.snapshotId && first.date !== last.date;
  const frueher = comparable ? answerOf(first, label) : null;
  const heute = answerOf(last, label);
  const changed = comparable && frueher && heute ? ratingToSmiley(first.value)?.id !== ratingToSmiley(last.value)?.id : null;
  return {
    frueher,
    heute,
    changed,
    note: changed === null ? null : changed ? DEVELOPMENT_TEXTS.changed : DEVELOPMENT_TEXTS.unchanged,
  };
}

/**
 * Gegenueberstellung der ersten und der juengsten Antwort je Frage. „Früher“ steht nur, wenn
 * die Antworten von verschiedenen Tagen stammen. Fragen ohne Antwort erscheinen nicht.
 */
export function buildDevelopmentView(
  snapshots: readonly LearningProfileSnapshot[],
  subjects: readonly Pick<Subject, 'id' | 'name'>[],
): DevelopmentView {
  const dims = firstAndLast(snapshots, (s) => cleanAssessments(s.assessments).map((a) => [a.dimension, a.value]));
  const subs = firstAndLast(snapshots, (s) => cleanSubjectAssessments(s.subjectAssessments).map((a) => [a.subjectId, a.value]));
  const rows = new Map<DevelopmentGroupId, DevelopmentRow[]>();
  const push = (g: DevelopmentGroupId, row: DevelopmentRow) => rows.set(g, [...(rows.get(g) ?? []), row]);

  const dimOrder = [...ONBOARDING_LEARNING_DIMENSIONS, ...(Object.keys(DIMENSION_GROUPS) as SelfAssessmentDimension[])];
  for (const dimension of [...new Set(dimOrder)]) {
    if (!dims.last.has(dimension)) continue;
    const q = LEARNING_QUESTIONS[dimension];
    push(DIMENSION_GROUPS[dimension], {
      key: `lernen:${dimension}`,
      kind: 'lernen',
      dimension,
      subjectId: null,
      question: q.question,
      ...compareRow(dims.first.get(dimension), dims.last.get(dimension), (s) => q.answers[s]),
    });
  }
  const name = (id: Id) => subjects.find((s) => s.id === id)?.name ?? 'Fach';
  for (const subjectId of [...subs.last.keys()].sort((a, b) => name(a).localeCompare(name(b), 'de') || a.localeCompare(b))) {
    push('interesse', {
      key: `fach:${subjectId}`,
      kind: 'fach',
      dimension: null,
      subjectId,
      question: name(subjectId),
      ...compareRow(subs.first.get(subjectId), subs.last.get(subjectId), (s) => SUBJECT_RATING_LABELS[s]),
    });
  }
  const groups = DEVELOPMENT_GROUP_ORDER.filter((g) => (rows.get(g)?.length ?? 0) > 0).map((id) => ({
    id,
    title: DEVELOPMENT_GROUP_TITLES[id],
    rows: rows.get(id) ?? [],
  }));
  return {
    hasComparison: groups.some((g) => g.rows.some((r) => r.changed !== null)),
    intro: DEVELOPMENT_TEXTS.intro,
    emptyText: DEVELOPMENT_TEXTS.empty,
    groups,
  };
}
