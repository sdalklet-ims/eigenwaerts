// Klassenarbeiten im Kalender (rein).
//
// 1) Prüfungstermin: ohne Uhrzeit ein Tageshinweis (keine erfundene Uhrzeit, keine Dauer),
//    mit Uhrzeit eine Zeitmarke am Beginn.
// 2) Belegte Zeit (Entscheidung, docs/entscheidungen.md Phase 5): Eine Zeitmarke belegt fuer
//    die Kollisionspruefung NUR das Startfeld [Beginn, Beginn + 15 Min) als 'exklusiv'. Das
//    ist keine angenommene Dauer der Arbeit (die kennen wir nicht), sondern verhindert nur,
//    dass ein Paket die Marke ueberdeckt. Ohne Uhrzeit belegt die Arbeit nichts.
// 3) Lernpakete werden wie Hausaufgabenpakete eingeplant: Eintrag kind 'lernen',
//    collisionClass 'aufgabe', packageRef { type: 'examLearningPackage' }, Pruefung mit
//    canPlace (Hort erlaubt, Schule/Sport abgelehnt, Freizeit mit Rueckfrage), Dauer =
//    Schaetzung, nie doppelt. Status nur am Paket.

import {
  SCHEMA_VERSIONS,
  type CalendarEvent,
  type Exam,
  type ExamLearningPackage,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type PackageStatus,
  type Subject,
  type TimeOfDay,
} from '../../../types';
import {
  PLACEMENT_MESSAGES,
  assignHortContainers,
  canPlace,
  minutesToTime,
  parseTimeOfDay,
  weekDates,
  type IdFactory,
  type Placeable,
  type PlacementItem,
} from '../../calendar/logic';
import type { PackageBlockInfo } from '../../calendar/state/weekData';
import {
  ESTIMATE_MESSAGES,
  findSubject,
  isEstimated,
  planPackageEventChange,
  subjectColorVar,
  type PlacementInput,
  type SchedulingRejectReason,
} from '../../homework/logic';
import { formatExamDate } from './dates';
import { EXAM_FIELD_MESSAGES, effectiveTime, effectiveTimeSource, type ExamTimeSource } from './effective';
import { isActiveExam, sortExams } from './queries';

/** So viel Zeit ab Beginn haelt eine Zeitmarke frei (keine Dauer der Arbeit!). */
export const EXAM_MARK_SLOT_MINUTES = 15;

export function examMarkId(examId: Id): Id {
  return `pruefung-marke:${examId}`;
}

export function isExamMarkId(id: Id): boolean {
  return id.startsWith('pruefung-marke:');
}

/** Belegtes Startfeld einer Arbeit mit Uhrzeit fuer canPlace; null ohne (gueltige) Uhrzeit. */
export function examMarkPlacement(exam: Exam): Placeable | null {
  if (!isActiveExam(exam)) return null;
  const time = effectiveTime(exam);
  const start = time ? parseTimeOfDay(time) : null;
  if (start === null) return null;
  return {
    id: examMarkId(exam.id),
    date: exam.date,
    startTime: minutesToTime(start),
    endTime: minutesToTime(Math.min(start + EXAM_MARK_SLOT_MINUTES, 1440)),
    collisionClass: 'exklusiv',
    title: exam.title,
  };
}

/** Alle Startfelder (fuer beliebige Tage; canPlace ignoriert andere Tage). */
export function examMarkPlacements(exams: readonly Exam[]): Placeable[] {
  return exams.map(examMarkPlacement).filter((m): m is Placeable => m !== null);
}

export type ExamCalendarItemKind = 'tageshinweis' | 'zeitmarke';

export interface ExamCalendarItem {
  examId: Id;
  date: IsoDate;
  /** 0 = Montag … 6 = Sonntag (das Raster zeigt Mo–Fr). */
  dayIndex: number;
  /** Nur bei Zeitmarke; nie erfunden. */
  time: TimeOfDay | null;
  timeSource: ExamTimeSource | null;
  title: string;
  subject: string;
  kind: ExamCalendarItemKind;
  /** Zugaenglicher Text, z. B. „Klassenarbeit: Mathearbeit, Fr 11. Dez, Uhrzeit noch unbekannt“. */
  label: string;
}

export const EXAM_CALENDAR_TEXTS = {
  symbol: '📝',
  timeUnknown: 'Uhrzeit noch unbekannt',
  markBlocked: (title: string) => `Um diese Zeit beginnt die Arbeit „${title}“. Such dir gern eine andere Zeit aus.`,
  afterExam: (title: string, date: IsoDate) =>
    `Die Arbeit „${title}“ ist am ${formatExamDate(date)}. Such dir gern eine Zeit davor aus.`,
} as const;

/** Pruefungstermine einer Woche (Montag … Sonntag), sortiert. */
export function buildExamCalendarItems(exams: readonly Exam[], weekMondayIso: IsoDate): ExamCalendarItem[] {
  const dates = weekDates(weekMondayIso);
  const items: ExamCalendarItem[] = [];
  for (const exam of sortExams(exams.filter(isActiveExam))) {
    const dayIndex = dates.indexOf(exam.date);
    if (dayIndex < 0) continue;
    const mark = examMarkPlacement(exam);
    const time = mark ? effectiveTime(exam) : null;
    items.push({
      examId: exam.id,
      date: exam.date,
      dayIndex,
      time,
      timeSource: time ? effectiveTimeSource(exam) : null,
      title: exam.title,
      subject: exam.subject,
      kind: time ? 'zeitmarke' : 'tageshinweis',
      label: `Klassenarbeit: ${exam.title}, ${formatExamDate(exam.date)}, ${time ? `${time} Uhr` : EXAM_CALENDAR_TEXTS.timeUnknown}`,
    });
  }
  return items;
}

/** Titel eines Lernpaket-Eintrags: „Mathearbeit: Einmaleins üben“. */
export function examPackageEventTitle(pkg: Pick<ExamLearningPackage, 'title'>, exam: Pick<Exam, 'title'>): string {
  const t = pkg.title.trim();
  return t ? `${exam.title}: ${t}` : exam.title;
}

export type ExamSchedulingRejectReason = SchedulingRejectReason | 'after_exam';

export type ExamSchedulingPlan =
  | { ok: true; event: CalendarEvent }
  | { ok: false; needsConfirmation: true; reason: 'overlaps_flexible'; message: string; confirmWithIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: ExamSchedulingRejectReason; message: string; conflictWithIds: Id[] };

function rejectPlan(reason: ExamSchedulingRejectReason, message: string, conflictWithIds: Id[] = []): ExamSchedulingPlan {
  return { ok: false, needsConfirmation: false, reason, message, conflictWithIds };
}

/** Liegt der Start nach der Arbeit? (anderer Tag danach oder am selben Tag ab bekannter Uhrzeit) */
export function isAfterExam(exam: Exam, date: IsoDate, startTime: TimeOfDay): boolean {
  if (date > exam.date) return true;
  if (date < exam.date) return false;
  const time = effectiveTime(exam);
  const start = parseTimeOfDay(startTime);
  const examStart = time ? parseTimeOfDay(time) : null;
  return start !== null && examStart !== null && start >= examStart;
}

/** Meldungen von canPlace, die eine Zeitmarke betreffen, verstaendlich umformulieren. */
function explainMarks(plan: ExamSchedulingPlan, marks: readonly Placeable[]): ExamSchedulingPlan {
  if (plan.ok || plan.needsConfirmation) return plan;
  const mark = marks.find((m) => plan.conflictWithIds.includes(m.id));
  return mark ? { ...plan, message: EXAM_CALENDAR_TEXTS.markBlocked(mark.title ?? '') } : plan;
}

/**
 * Neuer Kalendereintrag fuer ein Lernpaket (noch nicht gespeichert).
 * input.existing: Kalender des Tages; marks: Startfelder der Klassenarbeiten (examMarkPlacements).
 */
export function planExamPackagePlacement(
  pkg: ExamLearningPackage,
  exam: Exam,
  input: PlacementInput,
  marks: readonly Placeable[],
  now: IsoDateTime,
  makeId: IdFactory,
): ExamSchedulingPlan {
  if (exam.withdrawn) return rejectPlan('withdrawn', EXAM_FIELD_MESSAGES.withdrawn);
  if (!isEstimated(pkg)) return rejectPlan('needs_estimate', ESTIMATE_MESSAGES.needed);
  if (isAfterExam(exam, input.date, input.startTime)) return rejectPlan('after_exam', EXAM_CALENDAR_TEXTS.afterExam(exam.title, exam.date));
  const start = parseTimeOfDay(input.startTime);
  if (start === null || start + pkg.plannedMinutes > 1440) return rejectPlan('outside_day', PLACEMENT_MESSAGES.outside_day(input.bounds));
  const event: CalendarEvent = {
    id: makeId('termin'),
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    createdAt: now,
    updatedAt: now,
    title: examPackageEventTitle(pkg, exam),
    kind: 'lernen',
    collisionClass: 'aufgabe',
    date: input.date,
    startTime: input.startTime,
    endTime: minutesToTime(start + pkg.plannedMinutes),
    recurringEventId: null,
    packageRef: { type: 'examLearningPackage', id: pkg.id },
    hortContainerId: null,
    notes: null,
  };
  const existing: PlacementItem[] = [...input.existing, ...marks];
  const place = canPlace(event, existing, input.bounds);
  if (!place.ok) return explainMarks(rejectPlan(place.reason, place.message, place.conflictWithIds), marks);
  if (place.needsConfirmation && !input.confirmed) {
    return { ok: false, needsConfirmation: true, reason: 'overlaps_flexible', message: place.message, confirmWithIds: place.confirmWithIds };
  }
  const [withHort] = assignHortContainers([event], input.horts).events;
  return { ok: true, event: withHort ?? event };
}

/** Verschieben bzw. neue Dauer eines Lernpaket-Eintrags (nur der Eintrag aendert sich). */
export function planExamPackageEventChange(
  event: CalendarEvent,
  exam: Exam,
  input: PlacementInput,
  marks: readonly Placeable[],
  now: IsoDateTime,
  minutes?: number,
): ExamSchedulingPlan {
  if (isAfterExam(exam, input.date, input.startTime)) return rejectPlan('after_exam', EXAM_CALENDAR_TEXTS.afterExam(exam.title, exam.date));
  const plan = planPackageEventChange(event, { ...input, existing: [...input.existing, ...marks] }, now, minutes);
  return explainMarks(plan, marks);
}

/** Status, den ein Lernpaket-Eintrag zeigt (null = kein Lernpaket-Eintrag oder Paket fehlt). */
export function examStatusForEvent(
  event: Pick<CalendarEvent, 'packageRef'>,
  packages: readonly Pick<ExamLearningPackage, 'id' | 'status'>[],
): PackageStatus | null {
  const ref = event.packageRef;
  if (!ref || ref.type !== 'examLearningPackage') return null;
  return packages.find((p) => p.id === ref.id)?.status ?? null;
}

/**
 * Was ein Lernpaket-Eintrag im Raster zeigt (fuer toGridBlocks(view, packageInfo)):
 * Titel live aus Paket und Arbeit, Farbe aus dem Fach, Status vom Paket.
 */
export function examPackageBlockInfo(
  event: Pick<CalendarEvent, 'packageRef'>,
  packages: ReadonlyMap<Id, ExamLearningPackage>,
  exams: ReadonlyMap<Id, Exam>,
  subjects: readonly Subject[],
): PackageBlockInfo | null {
  const ref = event.packageRef;
  if (!ref || ref.type !== 'examLearningPackage') return null;
  const pkg = packages.get(ref.id);
  const exam = pkg ? exams.get(pkg.examId) : undefined;
  if (!pkg || !exam) return null;
  return {
    packageId: pkg.id,
    title: examPackageEventTitle(pkg, exam),
    colorVar: subjectColorVar(findSubject(subjects, exam.subject)?.color),
    status: pkg.status,
  };
}
