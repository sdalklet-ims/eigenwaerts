// Wochenbuch (Produktkonzept §19), rein: vergangene und laufende Wochen aus lokalen Daten.
//
// - Quelle sind ausschliesslich lokal gespeicherte Datensaetze (Aufgaben, Pakete, Kalender,
//   Reflexionen, Wochen-Schnappschuesse). Die online JSON wird nie gebraucht.
// - Wochenliste neueste zuerst, je Woche eine kurze sachliche Zusammenfassung mit Zahlen.
//   Keine Rangliste, keine „beste“ Woche, kein Vergleich zwischen Wochen.
// - Nicht abgeschlossene Wochen bleiben vollstaendig (offene Aufgaben werden gezeigt, nicht
//   versteckt). Kuenftige Wochen gehoeren nicht ins Wochenbuch.

import type {
  AssignmentPackage,
  CalendarEvent,
  DailyReflection,
  EventKind,
  Exam,
  ExamLearningPackage,
  ExamReflection,
  HortContainer,
  Id,
  IsoDate,
  IsoDateTime,
  PackageStatus,
  PersonalInsight,
  Subject,
  TimeOfDay,
  WeekId,
  WeekPlanExercise,
  WeekSnapshot,
  WeeklyAssignment,
  WeeklyReflection,
} from '../../../types';
import { isoWeekIdOf } from '../../../utils/dates';
import type { HortAssignmentInfo } from '../../calendar/logic';
import { examPackageEventTitle } from '../../exams/logic/calendar';
import { effectiveTime, effectiveTopics } from '../../exams/logic/effective';
import { findSubject, packageEventTitle, subjectColorVar } from '../../homework/logic';
import { hasAnyDailyAnswer, normalizeDailyReflection } from '../../daily/logic';
import {
  WEEKLY_REFLECTION_PRESENT_TEXT,
  dailyReflectionCountText,
  examCountText,
  optionalDoneText,
  requiredDoneText,
  weekTitle,
  WEEKDAY_SHORT,
} from './texts';
import { buildWeekReview, isAssignmentDone, weekRangeOf, weekStatusOf, type WeekReview, type WeekReviewInput, type WeekStatus } from './review';
import { hasAnyWeeklyAnswer, normalizeWeeklyReflection, type NormalizedWeeklyReflection } from './weeklyReflection';

// ------------------------------------------------------------------ Welche Wochen?

export interface WeekbookIdSources {
  weekSnapshots: readonly Pick<WeekSnapshot, 'weekId'>[];
  assignments: readonly Pick<WeeklyAssignment, 'weekId'>[];
  assignmentPackages: readonly Pick<AssignmentPackage, 'weekId'>[];
  calendarEvents: readonly Pick<CalendarEvent, 'date' | 'packageRef'>[];
  exams: readonly Pick<Exam, 'date'>[];
  dailyReflections: readonly DailyReflection[];
  weeklyReflections: readonly WeeklyReflection[];
}

/**
 * Alle Wochen mit eigenen Daten bis einschliesslich der Woche von today, neueste zuerst.
 * Wiederkehrende Termine allein machen keine Woche (sonst waere jede Woche dabei).
 */
export function collectWeekbookWeekIds(src: WeekbookIdSources, today: IsoDate): WeekId[] {
  const ids = new Set<WeekId>();
  const add = (id: WeekId | null | undefined) => {
    if (id) ids.add(id);
  };
  for (const s of src.weekSnapshots) add(s.weekId);
  for (const a of src.assignments) add(a.weekId);
  for (const p of src.assignmentPackages) add(p.weekId);
  for (const e of src.calendarEvents) if (e.packageRef) add(isoWeekIdOf(e.date));
  for (const e of src.exams) add(isoWeekIdOf(e.date));
  for (const r of src.dailyReflections) if (hasAnyDailyAnswer(r)) add(isoWeekIdOf(r.date));
  for (const r of src.weeklyReflections) if (hasAnyWeeklyAnswer(r)) add(r.weekId);
  return [...ids]
    .filter((id) => {
      const range = weekRangeOf(id);
      return range !== null && range.monday <= today;
    })
    .sort((a, b) => b.localeCompare(a));
}

// ------------------------------------------------------------------ Zusammenfassung

export interface WeekbookSummary {
  weekId: WeekId;
  /** „KW 49 · 30. Nov – 6. Dez“ */
  title: string;
  monday: IsoDate;
  sunday: IsoDate;
  status: WeekStatus;
  requiredDone: number;
  requiredTotal: number;
  optionalDone: number;
  optionalTotal: number;
  examCount: number;
  dailyReflectionCount: number;
  hasWeeklyReflection: boolean;
  /** Kurze sachliche Zeilen mit Zahlen (leer, wenn es nichts zu zaehlen gibt). */
  lines: string[];
}

export interface WeekbookSummaryInput {
  weekId: WeekId;
  today: IsoDate;
  /** Aufgaben und Pakete dieser Woche. */
  assignments: readonly WeeklyAssignment[];
  assignmentPackages: readonly Pick<AssignmentPackage, 'assignmentId' | 'status' | 'weekId'>[];
  /** Klassenarbeiten mit Datum in dieser Woche. */
  exams: readonly Pick<Exam, 'date' | 'withdrawn'>[];
  dailyReflections: readonly DailyReflection[];
  weeklyReflection: WeeklyReflection | null;
}

export function summarizeWeekbookWeek(input: WeekbookSummaryInput): WeekbookSummary | null {
  const range = weekRangeOf(input.weekId);
  if (!range) return null;
  const inWeek = (d: IsoDate) => d >= range.monday && d <= range.sunday;
  const packages = input.assignmentPackages.filter((p) => p.weekId === input.weekId);
  let requiredDone = 0;
  let requiredTotal = 0;
  let optionalDone = 0;
  let optionalTotal = 0;
  for (const a of input.assignments) {
    if (a.weekId !== input.weekId || a.withdrawn) continue;
    const done = isAssignmentDone(a.id, packages);
    if (a.required) {
      requiredTotal++;
      if (done) requiredDone++;
    } else {
      optionalTotal++;
      if (done) optionalDone++;
    }
  }
  const examCount = input.exams.filter((e) => inWeek(e.date) && !e.withdrawn).length;
  const dailyReflectionCount = new Set(input.dailyReflections.filter((r) => inWeek(r.date) && hasAnyDailyAnswer(r)).map((r) => r.date)).size;
  const hasWeeklyReflection = input.weeklyReflection !== null && hasAnyWeeklyAnswer(input.weeklyReflection);
  const lines = [
    requiredDoneText(requiredDone, requiredTotal),
    optionalDoneText(optionalDone, optionalTotal),
    examCountText(examCount),
    dailyReflectionCountText(dailyReflectionCount),
    hasWeeklyReflection ? WEEKLY_REFLECTION_PRESENT_TEXT : null,
  ].filter((l): l is string => l !== null);
  return {
    weekId: input.weekId,
    title: weekTitle(input.weekId),
    monday: range.monday,
    sunday: range.sunday,
    status: weekStatusOf(range, input.today),
    requiredDone,
    requiredTotal,
    optionalDone,
    optionalTotal,
    examCount,
    dailyReflectionCount,
    hasWeeklyReflection,
    lines,
  };
}

// ------------------------------------------------------------------ Kalenderuebersicht (Miniatur)

export type MiniBlockType = 'termin' | 'hort' | 'paket';

export interface MiniBlock {
  id: Id;
  type: MiniBlockType;
  kind: EventKind;
  title: string;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  /** Nur bei Paketen: Fach, Farbe, Art, Stand, Pflicht. */
  subjectName: string | null;
  colorVar: string | null;
  category: 'hausaufgabe' | 'lernpaket' | null;
  status: PackageStatus | null;
  required: boolean | null;
  /** Hort, der den Eintrag vollstaendig enthaelt. */
  hortId: Id | null;
}

export interface MiniExamMark {
  id: Id;
  title: string;
  subjectName: string;
  /** null = Uhrzeit unbekannt (nie erfunden). */
  time: TimeOfDay | null;
}

export interface MiniDay {
  date: IsoDate;
  weekday: number;
  label: string;
  /** Alle Eintraege inkl. Horte, nach Beginn sortiert. */
  blocks: MiniBlock[];
  exams: MiniExamMark[];
}

/** Ausschnitt einer Kalender-Wochenansicht (calendar/state/weekData.buildWeekView). */
export interface CalendarWeekLike {
  events: readonly CalendarEvent[];
  horts: readonly HortContainer[];
  hortInfo: Readonly<Record<Id, HortAssignmentInfo>>;
}

export interface PackageLookup {
  assignmentPackages: readonly AssignmentPackage[];
  assignments: readonly WeeklyAssignment[];
  examPackages: readonly ExamLearningPackage[];
  exams: readonly Exam[];
  subjects: readonly Subject[];
}

export function buildMiniCalendar(weekId: WeekId, calendar: CalendarWeekLike, lookup: PackageLookup): MiniDay[] {
  const range = weekRangeOf(weekId);
  if (!range) return [];
  const ap = new Map(lookup.assignmentPackages.map((p) => [p.id, p]));
  const as = new Map(lookup.assignments.map((a) => [a.id, a]));
  const ep = new Map(lookup.examPackages.map((p) => [p.id, p]));
  const ex = new Map(lookup.exams.map((e) => [e.id, e]));

  const eventBlock = (e: CalendarEvent): MiniBlock => {
    const base: MiniBlock = {
      id: e.id,
      type: e.packageRef ? 'paket' : 'termin',
      kind: e.kind,
      title: e.title,
      startTime: e.startTime,
      endTime: e.endTime,
      subjectName: null,
      colorVar: null,
      category: null,
      status: null,
      required: null,
      hortId: calendar.hortInfo[e.id]?.hortId ?? null,
    };
    const ref = e.packageRef;
    if (ref?.type === 'assignmentPackage') {
      const pkg = ap.get(ref.id);
      const a = pkg ? as.get(pkg.assignmentId) : undefined;
      if (pkg && a) {
        const subject = findSubject(lookup.subjects, a.subject);
        return {
          ...base,
          title: packageEventTitle(pkg, a, subject),
          subjectName: subject?.name ?? a.subject.trim(),
          colorVar: subjectColorVar(subject?.color),
          category: 'hausaufgabe',
          status: pkg.status,
          required: pkg.required,
        };
      }
    } else if (ref?.type === 'examLearningPackage') {
      const pkg = ep.get(ref.id);
      const exam = pkg ? ex.get(pkg.examId) : undefined;
      if (pkg && exam) {
        const subject = findSubject(lookup.subjects, exam.subject);
        return {
          ...base,
          title: examPackageEventTitle(pkg, exam),
          subjectName: subject?.name ?? exam.subject.trim(),
          colorVar: subjectColorVar(subject?.color),
          category: 'lernpaket',
          status: pkg.status,
        };
      }
    }
    return base;
  };

  return range.dates.map((date, i) => {
    const blocks: MiniBlock[] = [
      ...calendar.horts
        .filter((h) => h.date === date)
        .map(
          (h): MiniBlock => ({
            id: h.id,
            type: 'hort',
            kind: 'hort',
            title: h.title,
            startTime: h.startTime,
            endTime: h.endTime,
            subjectName: null,
            colorVar: null,
            category: null,
            status: null,
            required: null,
            hortId: null,
          }),
        ),
      ...calendar.events.filter((e) => e.date === date).map(eventBlock),
    ].sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime) || a.id.localeCompare(b.id));
    const exams = lookup.exams
      .filter((e) => e.date === date && !e.withdrawn)
      .map((e) => ({
        id: e.id,
        title: e.title,
        subjectName: findSubject(lookup.subjects, e.subject)?.name ?? e.subject.trim(),
        time: effectiveTime(e),
      }))
      .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.id.localeCompare(b.id));
    return { date, weekday: i + 1, label: WEEKDAY_SHORT[i] ?? '', blocks, exams };
  });
}

// ------------------------------------------------------------------ Aufgaben, Arbeiten, Entdeckungen

export interface WeekbookPackage {
  id: Id;
  title: string;
  pages: number[];
  /** null = nicht eingeschaetzt. */
  plannedMinutes: number | null;
  status: PackageStatus;
  /** Lage im Kalender, null = nicht eingeplant. */
  scheduled: { date: IsoDate; startTime: TimeOfDay; endTime: TimeOfDay } | null;
  completedAt: IsoDateTime | null;
}

export interface WeekbookAssignment {
  id: Id;
  subjectName: string;
  colorVar: string;
  description: string;
  material: string | null;
  pages: number[];
  exercises: WeekPlanExercise[];
  required: boolean;
  dueDate: IsoDate | null;
  source: WeeklyAssignment['source'];
  withdrawn: boolean;
  done: boolean;
  packages: WeekbookPackage[];
}

export interface WeekbookExam {
  id: Id;
  subjectName: string;
  title: string;
  date: IsoDate;
  time: TimeOfDay | null;
  topics: string[];
  withdrawn: boolean;
  learningPackages: WeekbookPackage[];
  reflection: ExamReflection | null;
}

export interface WeekbookPlanInfo {
  revision: number;
  importedAt: IsoDateTime;
  /** Mitteilungen aus dem Wochenplan (lokaler Schnappschuss). */
  announcements: string[];
}

function estimate(pkg: { estimatedAt?: string | null; plannedMinutes: number }): number | null {
  return pkg.estimatedAt === null ? null : pkg.plannedMinutes;
}

function scheduledOf(eventId: Id | null, events: ReadonlyMap<Id, CalendarEvent>): WeekbookPackage['scheduled'] {
  const e = eventId ? events.get(eventId) : undefined;
  return e ? { date: e.date, startTime: e.startTime, endTime: e.endTime } : null;
}

export function buildWeekbookAssignments(
  weekId: WeekId,
  lookup: Pick<PackageLookup, 'assignmentPackages' | 'assignments' | 'subjects'>,
  allEvents: readonly CalendarEvent[],
): WeekbookAssignment[] {
  const events = new Map(allEvents.map((e) => [e.id, e]));
  return lookup.assignments
    .filter((a) => a.weekId === weekId)
    .map((a) => {
      const subject = findSubject(lookup.subjects, a.subject);
      const packages = lookup.assignmentPackages
        .filter((p) => p.assignmentId === a.id)
        .sort((x, y) => x.order - y.order || x.id.localeCompare(y.id))
        .map((p) => ({
          id: p.id,
          title: packageEventTitle(p, a, subject),
          pages: [...p.pages],
          plannedMinutes: estimate(p),
          status: p.status,
          scheduled: scheduledOf(p.calendarEventId, events),
          completedAt: p.completedAt,
        }));
      return {
        id: a.id,
        subjectName: subject?.name ?? a.subject.trim(),
        colorVar: subjectColorVar(subject?.color),
        description: a.description,
        material: a.material,
        pages: [...a.pages],
        exercises: [...a.exercises],
        required: a.required,
        dueDate: a.dueDate,
        source: a.source,
        withdrawn: a.withdrawn !== null,
        done: packages.length > 0 && packages.every((p) => p.status === 'geschafft'),
        packages,
      };
    })
    .sort((x, y) => Number(y.required) - Number(x.required) || x.subjectName.localeCompare(y.subjectName, 'de') || x.id.localeCompare(y.id));
}

export function buildWeekbookExams(
  weekId: WeekId,
  lookup: Pick<PackageLookup, 'examPackages' | 'exams' | 'subjects'>,
  allEvents: readonly CalendarEvent[],
  examReflections: readonly ExamReflection[],
): WeekbookExam[] {
  const range = weekRangeOf(weekId);
  if (!range) return [];
  const events = new Map(allEvents.map((e) => [e.id, e]));
  return lookup.exams
    .filter((e) => e.date >= range.monday && e.date <= range.sunday)
    .map((exam) => ({
      id: exam.id,
      subjectName: findSubject(lookup.subjects, exam.subject)?.name ?? exam.subject.trim(),
      title: exam.title,
      date: exam.date,
      time: effectiveTime(exam),
      topics: effectiveTopics(exam),
      withdrawn: exam.withdrawn !== null,
      learningPackages: lookup.examPackages
        .filter((p) => p.examId === exam.id)
        .sort((x, y) => x.order - y.order || x.id.localeCompare(y.id))
        .map((p) => ({
          id: p.id,
          title: examPackageEventTitle(p, exam),
          pages: [],
          plannedMinutes: estimate(p),
          status: p.status,
          scheduled: scheduledOf(p.calendarEventId, events),
          completedAt: p.completedAt,
        })),
      reflection:
        [...examReflections.filter((r) => r.examId === exam.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/**
 * Entdeckungen, die zu dieser Woche gehoeren: Quellen aus Reflexionen der Woche bzw. selbst
 * aufgeschriebene, die in dieser Woche angelegt wurden. Abgelehnte erscheinen nie.
 */
export function insightsOfWeek(
  weekId: WeekId,
  insights: readonly PersonalInsight[],
  refs: { dailyReflectionIds: readonly Id[]; weeklyReflectionIds: readonly Id[]; examReflectionIds: readonly Id[] },
): PersonalInsight[] {
  const range = weekRangeOf(weekId);
  if (!range) return [];
  const daily = new Set(refs.dailyReflectionIds);
  const weekly = new Set(refs.weeklyReflectionIds);
  const exam = new Set(refs.examReflectionIds);
  return insights
    .filter((i) => i.status !== 'abgelehnt')
    .filter((i) =>
      i.sources.some((s) => {
        if (s.type === 'dailyReflection') return daily.has(s.id);
        if (s.type === 'weeklyReflection') return weekly.has(s.id);
        if (s.type === 'examReflection') return exam.has(s.id);
        const d = i.createdAt.slice(0, 10);
        return d >= range.monday && d <= range.sunday;
      }),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

// ------------------------------------------------------------------ Eine Woche komplett

export interface WeekbookWeekInput extends WeekReviewInput {
  calendar: CalendarWeekLike;
  /** Neuester lokaler Schnappschuss der Woche (null = Woche ohne importierten Plan). */
  snapshot: WeekSnapshot | null;
  examReflections: readonly ExamReflection[];
  insights: readonly PersonalInsight[];
}

export interface WeekbookWeek {
  summary: WeekbookSummary;
  review: WeekReview;
  days: MiniDay[];
  assignments: WeekbookAssignment[];
  exams: WeekbookExam[];
  plan: WeekbookPlanInfo | null;
  /** Tagesreflexionen mit Antworten, aufsteigend nach Datum (aeltere Datensaetze vervollstaendigt). */
  dailyReflections: Array<Required<DailyReflection>>;
  weeklyReflection: NormalizedWeeklyReflection | null;
  insights: PersonalInsight[];
}

function announcementText(a: WeekSnapshot['data']['announcements'][number]): string {
  return typeof a === 'string' ? a : a.title ? `${a.title}: ${a.text}` : a.text;
}

export function buildWeekbookWeek(input: WeekbookWeekInput): WeekbookWeek | null {
  const range = weekRangeOf(input.weekId);
  const review = buildWeekReview(input);
  if (!range || !review) return null;
  const inWeek = (d: IsoDate) => d >= range.monday && d <= range.sunday;
  const daily = input.dailyReflections.filter((r) => inWeek(r.date) && hasAnyDailyAnswer(r)).sort((a, b) => a.date.localeCompare(b.date));
  const weekly = input.weeklyReflection && hasAnyWeeklyAnswer(input.weeklyReflection) ? input.weeklyReflection : null;
  const summary = summarizeWeekbookWeek({
    weekId: input.weekId,
    today: input.today,
    assignments: input.assignments,
    assignmentPackages: input.assignmentPackages,
    exams: input.exams,
    dailyReflections: daily,
    weeklyReflection: weekly,
  });
  if (!summary) return null;
  const exams = buildWeekbookExams(input.weekId, input, input.allEvents ?? input.events, input.examReflections);
  const lookup: PackageLookup = {
    assignmentPackages: input.assignmentPackages,
    assignments: input.assignments,
    examPackages: input.examPackages,
    exams: input.exams,
    subjects: input.subjects,
  };
  return {
    summary,
    review,
    days: buildMiniCalendar(input.weekId, input.calendar, lookup),
    assignments: buildWeekbookAssignments(input.weekId, input, input.allEvents ?? input.events),
    exams,
    plan: input.snapshot
      ? {
          revision: input.snapshot.revision,
          importedAt: input.snapshot.importedAt,
          announcements: (input.snapshot.data.announcements ?? []).map(announcementText),
        }
      : null,
    dailyReflections: daily.map(normalizeDailyReflection),
    weeklyReflection: weekly ? normalizeWeeklyReflection(weekly) : null,
    insights: insightsOfWeek(input.weekId, input.insights, {
      dailyReflectionIds: daily.map((r) => r.id),
      weeklyReflectionIds: weekly ? [weekly.id] : [],
      examReflectionIds: exams.flatMap((e) => (e.reflection ? [e.reflection.id] : [])),
    }),
  };
}
