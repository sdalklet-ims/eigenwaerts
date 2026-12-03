// Wochenrueckblick (Produktkonzept §18), rein: sichtbarer Fortschritt einer Woche als
// konkrete Zahlen. Gilt fuer laufende, vergangene und unvollstaendige Wochen.
//
// - Pflichtaufgaben: geschafft = alle Pakete der Aufgabe geschafft (wie homework/logic/progress);
//   gestrichene Aufgaben zaehlen nicht. Freiwillige Aufgaben getrennt.
// - Nach Fach: Aufgaben je Fach (Anzeigename ueber die Faecher des Kindes).
// - Verteilung: eingeplante Pakete (Hausaufgaben und Lernpakete) je Wochentag laut Kalender.
// - Zeit: geplant = Dauer der eingeplanten Pakete; angegeben = nur aus Tagesreflexionen
//   (workedMinutes, sonst Summe packageMinutes). Ohne Angabe keine Zahl.
// - Lernorte: geplant und angegeben getrennt (collectLearningLocations).
// Keine Prozent, keine Wertung der Planungsqualitaet, keine Vergleiche zwischen Wochen.

import type {
  AssignmentPackage,
  CalendarEvent,
  DailyLocation,
  DailyReflection,
  Exam,
  ExamLearningPackage,
  IsoDate,
  PackageStatus,
  Subject,
  WeekId,
  WeeklyAssignment,
  WeeklyReflection,
} from '../../../types';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { computeWeekProgress, findSubject, type ProgressCounts } from '../../homework/logic';
import { eventMinutes, weekProgressLines, type LearningLocations, type PlannedLocation, type ProgressLine } from '../../daily/logic';
import {
  REVIEW_TEXTS,
  WEEKDAY_SHORT,
  dayDistributionText,
  optionalDoneText,
  plannedLocationText,
  plannedOnReportedDaysText,
  plannedTimeText,
  reportedLocationText,
  reportedTimeText,
  requiredDoneText,
  requiredOpenText,
  subjectAssignmentsText,
} from './texts';
import { normalizeWeeklyReflection, type NormalizedWeeklyReflection } from './weeklyReflection';

export type WeekStatus = 'laufend' | 'vergangen' | 'kommend';

export interface WeekRange {
  weekId: WeekId;
  monday: IsoDate;
  sunday: IsoDate;
  /** Montag … Sonntag. */
  dates: IsoDate[];
}

/** Montag bis Sonntag einer WeekId; null bei ungueltiger WeekId. */
export function weekRangeOf(weekId: WeekId): WeekRange | null {
  const monday = mondayOfWeek(weekId);
  if (!monday) return null;
  const dates = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i) as IsoDate);
  return { weekId, monday, sunday: dates[6] as IsoDate, dates };
}

export function weekStatusOf(range: Pick<WeekRange, 'monday' | 'sunday'>, today: IsoDate): WeekStatus {
  if (range.sunday < today) return 'vergangen';
  if (range.monday > today) return 'kommend';
  return 'laufend';
}

/** Wurde eine Aufgabe vollstaendig geschafft (mindestens ein Paket, alle geschafft)? */
export function isAssignmentDone(assignmentId: string, packages: readonly Pick<AssignmentPackage, 'assignmentId' | 'status'>[]): boolean {
  const own = packages.filter((p) => p.assignmentId === assignmentId);
  return own.length > 0 && own.every((p) => p.status === 'geschafft');
}

// ------------------------------------------------------------------ Eingaben und Ergebnis

export interface WeekReviewInput {
  weekId: WeekId;
  today: IsoDate;
  /** Aufgaben (duerfen auch andere Wochen enthalten; gezaehlt werden nur die mit weekId). */
  assignments: readonly WeeklyAssignment[];
  /** Hausaufgabenpakete (duerfen auch andere Wochen enthalten – noetig fuer eingeplante Pakete anderer Wochen). */
  assignmentPackages: readonly AssignmentPackage[];
  examPackages: readonly ExamLearningPackage[];
  exams: readonly Exam[];
  subjects: readonly Subject[];
  /** Kalendereintraege der Woche (nur solche mit packageRef zaehlen). */
  events: readonly CalendarEvent[];
  /**
   * Alle Kalendereintraege (um zu erkennen, ob ein Paket dieser Woche in einer anderen Woche
   * eingeplant ist). Standard: events.
   */
  allEvents?: readonly CalendarEvent[];
  /** Tagesreflexionen der Woche (eine je Tag). */
  dailyReflections: readonly DailyReflection[];
  weeklyReflection: WeeklyReflection | null;
  /** Geplante/angegebene Lernorte (null = nicht geladen). */
  locations: LearningLocations | null;
}

export interface AssignmentCounts {
  total: number;
  done: number;
  open: number;
}

export interface SubjectReview {
  subject: string;
  required: AssignmentCounts;
  optional: AssignmentCounts;
  /** „Mathe: 2 von 3 Aufgaben geschafft“ (Pflicht und freiwillig zusammen). */
  text: string;
}

export interface DayReview {
  date: IsoDate;
  /** 1 = Montag … 7 = Sonntag. */
  weekday: number;
  /** „Mo“ … „So“. */
  label: string;
  /** Eingeplante Pakete an diesem Tag (Hausaufgaben und Lernpakete). */
  plannedPackages: number;
  /** Davon geschafft (Stand des Pakets). */
  donePackages: number;
  /** Geplante Minuten (Dauer der Kalendereintraege). */
  plannedMinutes: number;
  /** Eigene Angabe aus der Tagesreflexion, null = nicht angegeben. */
  reportedMinutes: number | null;
  /** „Mi: 2 Pakete eingeplant, 1 geschafft“, null ohne Pakete. */
  text: string | null;
}

export interface WeekTimeReview {
  plannedMinutes: number;
  plannedCount: number;
  /** Summe der Angaben, null wenn an keinem Tag etwas angegeben wurde. */
  reportedMinutes: number | null;
  reportedDays: number;
  /** Geplante Minuten nur an Tagen mit Angabe (fuer einen fairen Vergleich). */
  plannedMinutesOnReportedDays: number;
  lines: string[];
  note: string;
}

export interface WeekLocationReview {
  plannedCounts: Record<PlannedLocation, number>;
  reportedCounts: Record<DailyLocation, number>;
  plannedLines: string[];
  reportedLines: string[];
}

export interface WeekReview extends WeekRange {
  status: WeekStatus;
  /** Gibt es in dieser Woche ueberhaupt Angaben? Sonst zeigt die UI emptyText. */
  hasData: boolean;
  emptyText: string;
  progress: {
    requiredAssignments: AssignmentCounts;
    optionalAssignments: AssignmentCounts;
    /** Paket-Zaehlung (wie „Heute“/„Aufgaben“). */
    requiredPackages: ProgressCounts;
    optionalPackages: ProgressCounts;
    /** Lernpakete fuer Klassenarbeiten, die in dieser Woche eingeplant sind. */
    learningPackages: ProgressCounts;
    /** Sachliche Zeilen: „3 von 5 Pflichtaufgaben geschafft“, „Noch 2 Pflichtaufgaben offen“, freiwillig getrennt. */
    lines: string[];
    /** Wochenzeilen wie in „Heute“ (Pflicht, je Fach, freiwillig – Symbol + Text). */
    packageLines: ProgressLine[];
    note: string;
  };
  subjects: SubjectReview[];
  days: DayReview[];
  /** Pakete dieser Woche, die nicht im Kalender liegen. */
  unscheduledPackages: number;
  time: WeekTimeReview;
  locations: WeekLocationReview | null;
  dailyReflectionCount: number;
  weeklyReflection: NormalizedWeeklyReflection | null;
}

function counts(): AssignmentCounts {
  return { total: 0, done: 0, open: 0 };
}

function emptyProgress(): ProgressCounts {
  return { total: 0, geschafft: 0, angefangen: 0, offen: 0 };
}

function addStatus(c: ProgressCounts, status: PackageStatus): void {
  c.total++;
  c[status]++;
}

/** Angegebene Minuten eines Tages: workedMinutes, sonst Summe der Paket-Angaben, sonst null. */
export function reportedMinutesOf(r: Pick<DailyReflection, 'workedMinutes' | 'packageMinutes'> | undefined): number | null {
  if (!r) return null;
  if (r.workedMinutes != null) return r.workedMinutes;
  const own = r.packageMinutes ?? [];
  return own.length > 0 ? own.reduce((s, x) => s + x.minutes, 0) : null;
}

// ------------------------------------------------------------------ Aufbau

export function buildWeekReview(input: WeekReviewInput): WeekReview | null {
  const range = weekRangeOf(input.weekId);
  if (!range) return null;
  const inWeek = (d: IsoDate) => d >= range.monday && d <= range.sunday;

  // --- Aufgaben (Pflicht/freiwillig getrennt, gestrichene zaehlen nicht)
  const active = input.assignments.filter((a) => a.weekId === input.weekId && !a.withdrawn);
  const weekPackages = input.assignmentPackages.filter((p) => p.weekId === input.weekId);
  const required = counts();
  const optional = counts();
  const bySubject = new Map<string, { required: AssignmentCounts; optional: AssignmentCounts }>();
  for (const a of active) {
    const done = isAssignmentDone(a.id, weekPackages);
    const name = findSubject(input.subjects, a.subject)?.name ?? a.subject.trim();
    const s = bySubject.get(name) ?? { required: counts(), optional: counts() };
    bySubject.set(name, s);
    for (const c of a.required ? [required, s.required] : [optional, s.optional]) {
      c.total++;
      if (done) c.done++;
      else c.open++;
    }
  }
  const subjects: SubjectReview[] = [...bySubject.entries()]
    .map(([subject, c]) => ({
      subject,
      required: c.required,
      optional: c.optional,
      text: subjectAssignmentsText(subject, c.required.done + c.optional.done, c.required.total + c.optional.total),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject, 'de'));

  const packageProgress = computeWeekProgress(weekPackages, input.assignments);
  const lines = [
    requiredDoneText(required.done, required.total),
    required.open > 0 ? requiredOpenText(required.open, required.total) : null,
    optionalDoneText(optional.done, optional.total),
  ].filter((l): l is string => l !== null);

  // --- Kalender: eingeplante Pakete je Tag
  const allAp = new Map(input.assignmentPackages.map((p) => [p.id, p]));
  const ep = new Map(input.examPackages.map((p) => [p.id, p]));
  const packageEvents = input.events.filter((e) => e.packageRef !== null && inWeek(e.date));
  const reflectionsByDate = new Map(input.dailyReflections.filter((r) => inWeek(r.date)).map((r) => [r.date, r]));
  const learning = emptyProgress();
  const days: DayReview[] = range.dates.map((date, i) => {
    const events = packageEvents.filter((e) => e.date === date);
    let done = 0;
    let minutes = 0;
    for (const e of events) {
      const ref = e.packageRef;
      const status = ref?.type === 'assignmentPackage' ? allAp.get(ref.id)?.status : ref ? ep.get(ref.id)?.status : undefined;
      if (status === 'geschafft') done++;
      if (ref?.type === 'examLearningPackage' && status) addStatus(learning, status);
      minutes += eventMinutes(e);
    }
    const label = WEEKDAY_SHORT[i] ?? '';
    return {
      date,
      weekday: i + 1,
      label,
      plannedPackages: events.length,
      donePackages: done,
      plannedMinutes: minutes,
      reportedMinutes: reportedMinutesOf(reflectionsByDate.get(date)),
      text: dayDistributionText(label, events.length, done),
    };
  });
  const scheduledIds = new Set((input.allEvents ?? input.events).map((e) => e.id));
  const unscheduledPackages = weekPackages.filter(
    (p) => (p.calendarEventId === null || !scheduledIds.has(p.calendarEventId)) && p.status !== 'geschafft' && !isWithdrawn(p, input.assignments),
  ).length;

  // --- Zeit
  const plannedMinutes = days.reduce((s, d) => s + d.plannedMinutes, 0);
  const plannedCount = packageEvents.length;
  const reportedDaysList = days.filter((d) => d.reportedMinutes !== null);
  const reportedMinutes = reportedDaysList.length > 0 ? reportedDaysList.reduce((s, d) => s + (d.reportedMinutes ?? 0), 0) : null;
  const plannedOnReported = reportedDaysList.reduce((s, d) => s + d.plannedMinutes, 0);
  const timeLines: string[] = [];
  if (plannedCount > 0) timeLines.push(plannedTimeText(plannedMinutes));
  if (reportedMinutes !== null) {
    timeLines.push(reportedTimeText(reportedDaysList.length, reportedMinutes));
    if (plannedCount > 0 && reportedDaysList.length < days.filter((d) => d.plannedPackages > 0).length) {
      timeLines.push(plannedOnReportedDaysText(plannedOnReported));
    }
  }

  // --- Lernorte (geplant und angegeben getrennt)
  let locations: WeekLocationReview | null = null;
  if (input.locations) {
    const l = input.locations;
    locations = {
      plannedCounts: { ...l.plannedCounts },
      reportedCounts: { ...l.reportedCounts },
      plannedLines: (['hort', 'zuhause'] as const).filter((k) => l.plannedCounts[k] > 0).map((k) => plannedLocationText(k, l.plannedCounts[k])),
      reportedLines: (['hort', 'zuhause', 'beides', 'weiss-nicht'] as const)
        .filter((k) => l.reportedCounts[k] > 0)
        .map((k) => reportedLocationText(k, l.reportedCounts[k])),
    };
  }

  const dailyReflectionCount = reflectionsByDate.size;
  const weeklyReflection = input.weeklyReflection ? normalizeWeeklyReflection(input.weeklyReflection) : null;
  const hasData =
    active.length > 0 || weekPackages.length > 0 || packageEvents.length > 0 || dailyReflectionCount > 0 || weeklyReflection !== null;

  return {
    ...range,
    status: weekStatusOf(range, input.today),
    hasData,
    emptyText: REVIEW_TEXTS.empty,
    progress: {
      requiredAssignments: required,
      optionalAssignments: optional,
      requiredPackages: packageProgress.required,
      optionalPackages: packageProgress.optional,
      learningPackages: learning,
      lines,
      packageLines: weekProgressLines(packageProgress),
      note: REVIEW_TEXTS.packageNote,
    },
    subjects,
    days,
    unscheduledPackages,
    time: {
      plannedMinutes,
      plannedCount,
      reportedMinutes,
      reportedDays: reportedDaysList.length,
      plannedMinutesOnReportedDays: plannedOnReported,
      lines: timeLines,
      note: REVIEW_TEXTS.timeNote,
    },
    locations,
    dailyReflectionCount,
    weeklyReflection,
  };
}

function isWithdrawn(p: Pick<AssignmentPackage, 'assignmentId'>, assignments: readonly WeeklyAssignment[]): boolean {
  const a = assignments.find((x) => x.id === p.assignmentId);
  return !a || a.withdrawn !== null;
}
