// Ansichtsdaten fuer den Tab „Arbeiten“ und die Kalender-Anbindung der Lernpakete (rein, testbar).
// Baut aus der fertigen Logik die View-Modelle der fertigen Komponenten (ExamView, ExamPackageView).

import type { CalendarEvent, Exam, ExamLearningPackage, Id, IsoDate, Subject } from '../../../types';
import { findSubject, subjectColorVar } from '../../homework/logic';
import { ratingToSmiley } from '../../profile/logic/rating';
import {
  examDayText,
  examPackageEventTitle,
  examPackageMinutes,
  examPackagesOf,
  formatExamDate,
  latestSelfAssessment,
  type ExamOverviewItem,
} from '../logic';
import type { ExamPackageView, ExamView, SelfAssessmentValue } from '../components/types';

/** „Di 8. Dez, 15:00“ – mit Datum, weil Lernpakete in verschiedenen Wochen liegen koennen. */
export function examEventWhen(event: Pick<CalendarEvent, 'date' | 'startTime'>): string {
  return `${formatExamDate(event.date)}, ${event.startTime}`;
}

export function selfAssessmentValue(pkg: Pick<ExamLearningPackage, 'selfAssessments'>): SelfAssessmentValue | null {
  const latest = latestSelfAssessment(pkg);
  const smiley = latest ? ratingToSmiley(latest.value) : null;
  return smiley ? (smiley.value as SelfAssessmentValue) : null;
}

export function toExamPackageView(pkg: ExamLearningPackage, events: ReadonlyMap<Id, CalendarEvent>): ExamPackageView {
  const event = pkg.calendarEventId ? events.get(pkg.calendarEventId) : undefined;
  return {
    id: pkg.id,
    title: pkg.title,
    topics: [...pkg.topics],
    plannedMinutes: examPackageMinutes(pkg),
    status: pkg.status,
    scheduledLabel: event ? examEventWhen(event) : null,
    selfAssessment: selfAssessmentValue(pkg),
  };
}

/** Uhrzeit wie in der Karte: „08:00 Uhr“, eigene Angabe gekennzeichnet; null = unbekannt (nie erfunden). */
export function examTimeLabel(item: Pick<ExamOverviewItem, 'time' | 'timeSource'>): string | null {
  if (!item.time) return null;
  return item.timeSource === 'eigene' ? `${item.time} Uhr (selbst eingetragen)` : `${item.time} Uhr`;
}

export function examColorVar(exam: Pick<Exam, 'subject'>, subjects: readonly Subject[]): string {
  return subjectColorVar(findSubject(subjects, exam.subject)?.color);
}

export function toExamView(
  item: ExamOverviewItem,
  packages: readonly ExamLearningPackage[],
  events: ReadonlyMap<Id, CalendarEvent>,
  subjects: readonly Subject[],
): ExamView {
  const subject = findSubject(subjects, item.exam.subject);
  return {
    id: item.exam.id,
    subject: subject?.name ?? item.exam.subject,
    subjectColorVar: subjectColorVar(subject?.color),
    ...(subject?.icon ? { subjectSymbol: subject.icon } : {}),
    title: item.exam.title,
    dateLabel: item.dateText,
    timeLabel: examTimeLabel(item),
    countdownLabel: item.dayText,
    topics: item.topics,
    topicsKnown: item.topics.length > 0,
    packages: examPackagesOf(packages, item.exam.id).map((p) => toExamPackageView(p, events)),
    ...(item.progressText ? { progressText: item.progressText } : {}),
  };
}

/** Was Kalender und Sheets zu einem Lernpaket wissen muessen (Gegenstueck zu PackageInfo). */
export interface ExamPackageInfo {
  pkg: ExamLearningPackage;
  exam: Exam;
  subject: Subject | undefined;
  colorVar: string;
  /** Titel wie im Kalender, z. B. „Mathearbeit: Einmaleins üben“. */
  title: string;
  /** Kurzlabel = Name des Pakets. */
  label: string;
  minutes: number | null;
}

export function buildExamPackageInfo(
  packages: readonly ExamLearningPackage[],
  exams: readonly Exam[],
  subjects: readonly Subject[],
): Map<Id, ExamPackageInfo> {
  const byId = new Map(exams.map((e) => [e.id, e]));
  const out = new Map<Id, ExamPackageInfo>();
  for (const pkg of packages) {
    const exam = byId.get(pkg.examId);
    if (!exam) continue;
    const subject = findSubject(subjects, exam.subject);
    out.set(pkg.id, {
      pkg,
      exam,
      subject,
      colorVar: subjectColorVar(subject?.color),
      title: examPackageEventTitle(pkg, exam),
      label: pkg.title,
      minutes: examPackageMinutes(pkg),
    });
  }
  return out;
}

/** Ueberschrift einer Arbeit in der Leiste: „Mathearbeit · Fr 11. Dez · in 9 Tagen“. */
export function examGroupHeading(exam: Pick<Exam, 'title' | 'date'>, today: IsoDate): string {
  return `${exam.title} · ${formatExamDate(exam.date)} · ${examDayText(exam.date, today)}`;
}

/** Lernpakete, deren Eintrag in der angezeigten Woche liegt (fuer die Fortschrittszeile im Wochenkopf). */
export function examPackagesInWeek(
  infos: ReadonlyMap<Id, ExamPackageInfo>,
  events: ReadonlyMap<Id, Pick<CalendarEvent, 'date'>>,
  weekDates: readonly IsoDate[],
): ExamLearningPackage[] {
  const dates = new Set(weekDates);
  const out: ExamLearningPackage[] = [];
  for (const { pkg } of infos.values()) {
    const event = pkg.calendarEventId ? events.get(pkg.calendarEventId) : undefined;
    if (event && dates.has(event.date)) out.push(pkg);
  }
  return out;
}

/** „Für Klassenarbeiten: 1 von 2 Lernpaketen geschafft“ – null ohne Lernpakete in der Woche. */
export function examWeekProgressText(packages: readonly Pick<ExamLearningPackage, 'status'>[]): string | null {
  if (packages.length === 0) return null;
  const done = packages.filter((p) => p.status === 'geschafft').length;
  return `Für Klassenarbeiten: ${done} von ${packages.length} ${packages.length === 1 ? 'Lernpaket' : 'Lernpaketen'} geschafft`;
}

/** Wochen (Montage) von der Woche von `from` bis zur Woche von `to` (hoechstens `max`). */
export function mondaysBetween(fromMonday: IsoDate, toMonday: IsoDate, addDays: (iso: IsoDate, n: number) => IsoDate | null, max = 8): IsoDate[] {
  const out: IsoDate[] = [];
  let m: IsoDate | null = fromMonday;
  while (m && m <= toMonday && out.length < max) {
    out.push(m);
    m = addDays(m, 7);
  }
  return out.length ? out : [fromMonday];
}
