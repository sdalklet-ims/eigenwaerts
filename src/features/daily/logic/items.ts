// Gemeinsame Bausteine fuer beide Paketarten (Hausaufgabenpakete und Lernpakete), damit
// „Heute“ und „Noch offene Aufgaben“ nicht zwischen ihnen unterscheiden muessen.
// „Jetzt“ ist immer ein Parameter (DayMoment) – es gibt keine versteckte Uhr.

import type {
  AssignmentPackage,
  CalendarEvent,
  Exam,
  ExamLearningPackage,
  Id,
  IsoDate,
  PackageRef,
  PackageStatus,
  Subject,
  TimeOfDay,
  WeeklyAssignment,
} from '../../../types';
import { parseTimeOfDay } from '../../calendar/logic';
import { examPackageEventTitle } from '../../exams/logic/calendar';
import { findSubject, formatPages, packageEventTitle, subjectColorVar } from '../../homework/logic';

/** Ein Verweis auf ein Paket beliebiger Art (gleich dem packageRef eines Kalendereintrags). */
export type ItemRef = PackageRef;

/** Hausaufgabe oder Lernen fuer eine Klassenarbeit. */
export type ItemCategory = 'hausaufgabe' | 'lernpaket';

/**
 * „Jetzt“ fuer die Tageslogik: Datum und (optional) Uhrzeit, lokal.
 * time null = nur das Datum ist bekannt; dann gilt nur ein frueherer Tag als vorbei.
 */
export interface DayMoment {
  date: IsoDate;
  time: TimeOfDay | null;
}

/** Hilfe fuer die UI: lokales Datum und Uhrzeit eines Date-Objekts (explizit aufrufen). */
export function momentOf(d: Date): DayMoment {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

export function refKey(ref: ItemRef): string {
  return `${ref.type}:${ref.id}`;
}

export function sameRef(a: ItemRef, b: ItemRef): boolean {
  return a.type === b.type && a.id === b.id;
}

/** Ist ein Zeitraum an einem Tag zum Zeitpunkt now vorbei (Ende erreicht)? */
export function isOver(date: IsoDate, endTime: TimeOfDay, now: DayMoment): boolean {
  if (date < now.date) return true;
  if (date > now.date || now.time === null) return false;
  const end = parseTimeOfDay(endTime);
  const t = parseTimeOfDay(now.time);
  return end !== null && t !== null && end <= t;
}

/** Was „Heute“ und „Noch offen“ ueber ein Paket zeigen (aus dem Paket, nicht aus dem Eintrag). */
export interface ItemInfo {
  ref: ItemRef;
  category: ItemCategory;
  /** z. B. „Mathematik S. 24–25“ bzw. „Mathearbeit: Einmaleins üben“. */
  title: string;
  /** Anzeigename des Fachs. */
  subjectName: string;
  /** CSS-Variable der Fachfarbe. */
  colorVar: string;
  status: PackageStatus;
  /** Hausaufgabe: Pflicht/freiwillig vom Paket; Lernpaket: null (weder Pflicht noch freiwillig). */
  required: boolean | null;
  /** Geschaetzte Minuten, null = noch nicht eingeschaetzt. */
  estimatedMinutes: number | null;
  /** „S. 24–25“ bzw. Themen, leer wenn unbekannt. */
  detail: string;
  /** Material (Buch/Heft) der Aufgabe, falls bekannt. */
  material: string | null;
  assignmentId: Id | null;
  examId: Id | null;
  /** Abgabedatum der Aufgabe (nur wenn bekannt; Lernpakete: null). */
  dueDate: IsoDate | null;
  /** Datum der Klassenarbeit (nur Lernpakete). */
  examDate: IsoDate | null;
  /** Aufgabe/Arbeit steht nicht mehr im Wochenplan (Paket bleibt erhalten). */
  withdrawn: boolean;
  calendarEventId: Id | null;
}

function estimated(pkg: { estimatedAt?: string | null; plannedMinutes: number }): number | null {
  return pkg.estimatedAt === null ? null : pkg.plannedMinutes;
}

export function assignmentItemInfo(pkg: AssignmentPackage, assignment: WeeklyAssignment, subjects: readonly Subject[]): ItemInfo {
  const subject = findSubject(subjects, assignment.subject);
  return {
    ref: { type: 'assignmentPackage', id: pkg.id },
    category: 'hausaufgabe',
    title: packageEventTitle(pkg, assignment, subject),
    subjectName: subject?.name ?? assignment.subject.trim(),
    colorVar: subjectColorVar(subject?.color),
    status: pkg.status,
    required: pkg.required,
    estimatedMinutes: estimated(pkg),
    detail: formatPages(pkg.pages),
    material: assignment.material,
    assignmentId: assignment.id,
    examId: null,
    dueDate: assignment.dueDate,
    examDate: null,
    withdrawn: assignment.withdrawn !== null,
    calendarEventId: pkg.calendarEventId,
  };
}

export function examItemInfo(pkg: ExamLearningPackage, exam: Exam, subjects: readonly Subject[]): ItemInfo {
  const subject = findSubject(subjects, exam.subject);
  return {
    ref: { type: 'examLearningPackage', id: pkg.id },
    category: 'lernpaket',
    title: examPackageEventTitle(pkg, exam),
    subjectName: subject?.name ?? exam.subject.trim(),
    colorVar: subjectColorVar(subject?.color),
    status: pkg.status,
    required: null,
    estimatedMinutes: estimated(pkg),
    detail: pkg.topics.join(', '),
    material: null,
    assignmentId: null,
    examId: exam.id,
    dueDate: null,
    examDate: exam.date,
    withdrawn: exam.withdrawn !== null,
    calendarEventId: pkg.calendarEventId,
  };
}

/** Alle Daten, aus denen ItemInfos gebildet werden. */
export interface ItemSources {
  assignmentPackages: readonly AssignmentPackage[];
  assignments: readonly WeeklyAssignment[];
  examPackages: readonly ExamLearningPackage[];
  exams: readonly Exam[];
  subjects: readonly Subject[];
}

/** Nachschlagen per Ref; null, wenn Paket oder Aufgabe/Arbeit fehlt. */
export function createItemResolver(src: ItemSources): (ref: ItemRef) => ItemInfo | null {
  const ap = new Map(src.assignmentPackages.map((p) => [p.id, p]));
  const as = new Map(src.assignments.map((a) => [a.id, a]));
  const ep = new Map(src.examPackages.map((p) => [p.id, p]));
  const ex = new Map(src.exams.map((e) => [e.id, e]));
  return (ref) => {
    if (ref.type === 'assignmentPackage') {
      const pkg = ap.get(ref.id);
      const a = pkg ? as.get(pkg.assignmentId) : undefined;
      return pkg && a ? assignmentItemInfo(pkg, a, src.subjects) : null;
    }
    const pkg = ep.get(ref.id);
    const e = pkg ? ex.get(pkg.examId) : undefined;
    return pkg && e ? examItemInfo(pkg, e, src.subjects) : null;
  };
}

/** Alle Pakete beider Arten als ItemInfo (Pakete ohne Aufgabe/Arbeit fallen heraus). */
export function allItemInfos(src: ItemSources): ItemInfo[] {
  const resolve = createItemResolver(src);
  const refs: ItemRef[] = [
    ...src.assignmentPackages.map((p) => ({ type: 'assignmentPackage', id: p.id }) as const),
    ...src.examPackages.map((p) => ({ type: 'examLearningPackage', id: p.id }) as const),
  ];
  return refs.map(resolve).filter((i): i is ItemInfo => i !== null);
}

/** Dauer eines Eintrags in Minuten (0 bei ungueltigen Zeiten). */
export function eventMinutes(event: Pick<CalendarEvent, 'startTime' | 'endTime'>): number {
  const s = parseTimeOfDay(event.startTime);
  const e = parseTimeOfDay(event.endTime);
  return s !== null && e !== null && e > s ? e - s : 0;
}
