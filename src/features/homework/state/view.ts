// Ansichtsdaten fuer den Aufgaben-Tab und die Leiste „Noch einzuplanen“ (rein, testbar).
// Baut aus Diensten/Logik die View-Modelle der fertigen Komponenten (TaskView, PackageView).

import type { AssignmentPackage, CalendarEvent, Id, IsoDate, PackageStatus, Subject, WeeklyAssignment } from '../../../types';
import { WEEKDAYS_SHORT, formatDayMonth } from '../../calendar/components/format';
import { weekdayOf } from '../../calendar/logic';
import {
  PACKAGE_EDIT_MESSAGES,
  cutPoints,
  findSubject,
  formatPages,
  normalizePages,
  packageEventColorVar,
  packageEventTitle,
  packageMinutes,
  packagesOf,
  type GroupedPackages,
  type PackageItem,
  type ProgressCounts,
  type WeekProgress,
} from '../logic';
import type { PackageView, TaskView } from '../components/types';

/** „Mi“ / „Mi 15:00“ für einen Kalendereintrag. */
export function shortWhen(event: Pick<CalendarEvent, 'date' | 'startTime'>, withTime = true): string {
  const wd = weekdayOf(event.date);
  const day = wd !== null && wd <= 5 ? WEEKDAYS_SHORT[wd - 1] : formatDayMonth(event.date);
  return withTime ? `${day} ${event.startTime}` : `${day ?? ''}`;
}

/** Abgabe ohne Präfix, z. B. „Fr 4. Dez“. */
export function dueLabel(date: IsoDate | null): string | null {
  if (!date) return null;
  const wd = weekdayOf(date);
  const day = wd !== null && wd <= 5 ? `${WEEKDAYS_SHORT[wd - 1]} ` : '';
  return `${day}${formatDayMonth(date)}`.trim() || null;
}

/** Anzeige eines Pakets: Seiten, sonst Titel, sonst „Ganze Aufgabe“. */
export function packageLabel(pkg: Pick<AssignmentPackage, 'pages' | 'title'>): string {
  const pages = formatPages(pkg.pages);
  if (pages) return pages;
  if (pkg.title && pkg.title.trim() !== '') return pkg.title.trim();
  return 'Ganze Aufgabe';
}

export function toPackageView(pkg: AssignmentPackage, events: ReadonlyMap<Id, CalendarEvent>): PackageView {
  const event = pkg.calendarEventId ? events.get(pkg.calendarEventId) : undefined;
  return {
    id: pkg.id,
    label: packageLabel(pkg),
    pages: [...pkg.pages],
    plannedMinutes: packageMinutes(pkg),
    status: pkg.status,
    scheduledLabel: event ? shortWhen(event) : null,
  };
}

/** Freundlicher Grund, warum eine Trennstelle gerade nicht geht. */
function lockReason(status: PackageStatus): string | null {
  if (status === 'geschafft') return PACKAGE_EDIT_MESSAGES.package_done;
  if (status === 'angefangen') return PACKAGE_EDIT_MESSAGES.package_in_progress;
  return null;
}

/**
 * Gesperrte Trennstellen einer Aufgabe (Schlüssel = Seite vor der Trennstelle):
 * Schneiden in angefangenen/geschafften Paketen und Zusammenlegen mit ihnen.
 */
export function lockedCuts(packages: readonly AssignmentPackage[], assignmentId: Id): Record<number, string> {
  const own = packagesOf(packages, assignmentId);
  const locked: Record<number, string> = {};
  own.forEach((p, i) => {
    p.pages.forEach((page, j) => {
      const isLast = j === p.pages.length - 1;
      if (!isLast) {
        const reason = lockReason(p.status);
        if (reason) locked[page] = reason;
        return;
      }
      const next = own[i + 1];
      if (!next) return;
      const reason = lockReason(p.status) ?? lockReason(next.status);
      if (reason) locked[page] = reason;
    });
  });
  return locked;
}

export interface SubjectSection {
  key: string;
  subjectName: string;
  colorVar: string;
  symbol?: string;
  tasks: TaskView[];
  /** Pakete dieses Fachs, Pflicht/freiwillig getrennt gezählt. */
  required: ProgressCounts;
  optional: ProgressCounts;
  cutsByTask: Record<string, number[]>;
  disabledByTask: Record<string, Record<number, string>>;
}

function emptyCounts(): ProgressCounts {
  return { total: 0, geschafft: 0, angefangen: 0, offen: 0 };
}

function subjectKeyOf(subject: Subject | null, name: string): string {
  return subject?.id ?? `name:${name.trim().toLocaleLowerCase('de')}`;
}

/**
 * Fach-Abschnitte für den Aufgaben-Tab: je Fach alle Aufgaben (Pflicht und freiwillig,
 * SubjectGroup trennt sie), mit Paketen in Seitenreihenfolge und Trennstellen.
 */
export function buildSubjectSections(
  groups: GroupedPackages,
  allPackages: readonly AssignmentPackage[],
  events: ReadonlyMap<Id, CalendarEvent>,
): SubjectSection[] {
  const sections = new Map<string, SubjectSection>();
  const taskById = new Map<string, TaskView>();
  for (const group of [...groups.required, ...groups.optional]) {
    const key = subjectKeyOf(group.subject, group.subjectName);
    const section =
      sections.get(key) ??
      ({
        key,
        subjectName: group.subjectName,
        colorVar: packageEventColorVar(group.subject ?? undefined),
        ...(group.subject?.icon ? { symbol: group.subject.icon } : {}),
        tasks: [],
        required: emptyCounts(),
        optional: emptyCounts(),
        cutsByTask: {},
        disabledByTask: {},
      } satisfies SubjectSection);
    sections.set(key, section);
    for (const { pkg, assignment } of group.items) {
      const counts = pkg.required ? section.required : section.optional;
      counts.total++;
      counts[pkg.status]++;
      let task = taskById.get(assignment.id);
      if (!task) {
        task = {
          id: assignment.id,
          subject: section.subjectName,
          subjectColorVar: section.colorVar,
          ...(section.symbol ? { subjectSymbol: section.symbol } : {}),
          material: assignment.material,
          description: taskTitle(assignment),
          pages: [],
          required: assignment.required,
          dueLabel: dueLabel(assignment.dueDate),
          packages: [],
        };
        taskById.set(assignment.id, task);
        section.tasks.push(task);
        section.cutsByTask[assignment.id] = cutPoints(allPackages, assignment.id);
        section.disabledByTask[assignment.id] = lockedCuts(allPackages, assignment.id);
      }
      task.packages.push(toPackageView(pkg, events));
      task.pages = normalizePages([...task.pages, ...pkg.pages]);
    }
  }
  return [...sections.values()].sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'de'));
}

export function taskTitle(assignment: Pick<WeeklyAssignment, 'description' | 'material' | 'subject'>): string {
  const d = assignment.description.trim();
  if (d) return d;
  return assignment.material?.trim() || assignment.subject;
}

/** Was der Kalender zu einem Paket-Eintrag wissen muss. */
export interface PackageInfo {
  pkg: AssignmentPackage;
  assignment: WeeklyAssignment;
  subject: Subject | undefined;
  /** CSS-Variable der Fachfarbe. */
  colorVar: string;
  /** Titel wie im Kalender, z. B. „Mathematik S. 24–25“. */
  title: string;
  /** Kurzlabel, z. B. „S. 24–25“. */
  label: string;
  minutes: number | null;
}

export function buildPackageInfo(
  packages: readonly AssignmentPackage[],
  assignments: readonly WeeklyAssignment[],
  subjects: readonly Subject[],
): Map<Id, PackageInfo> {
  const byId = new Map(assignments.map((a) => [a.id, a]));
  const out = new Map<Id, PackageInfo>();
  for (const pkg of packages) {
    const assignment = byId.get(pkg.assignmentId);
    if (!assignment) continue;
    const subject = findSubject(subjects, assignment.subject);
    out.set(pkg.id, {
      pkg,
      assignment,
      subject,
      colorVar: packageEventColorVar(subject),
      title: packageEventTitle(pkg, assignment, subject),
      label: packageLabel(pkg),
      minutes: packageMinutes(pkg),
    });
  }
  return out;
}

/** Leiste „Noch einzuplanen“: je Fach, Pflicht vor freiwillig. */
export interface UnscheduledGroup {
  key: string;
  subjectName: string;
  colorVar: string;
  required: PackageItem[];
  optional: PackageItem[];
}

export function buildUnscheduledGroups(groups: GroupedPackages): UnscheduledGroup[] {
  const map = new Map<string, UnscheduledGroup>();
  for (const [list, required] of [
    [groups.required, true],
    [groups.optional, false],
  ] as const) {
    for (const g of list) {
      const key = subjectKeyOf(g.subject, g.subjectName);
      const entry =
        map.get(key) ?? { key, subjectName: g.subjectName, colorVar: packageEventColorVar(g.subject ?? undefined), required: [], optional: [] };
      (required ? entry.required : entry.optional).push(...g.items);
      map.set(key, entry);
    }
  }
  return [...map.values()].sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'de'));
}

/** Symbol für die Wochenzeile: nichts geschafft ○, teilweise ◐, alles ✓. */
export function progressSymbol(progress: Pick<WeekProgress, 'requiredAssignments' | 'required'>): PackageStatus {
  const { total, done } = progress.requiredAssignments;
  if (total > 0 && done === total) return 'geschafft';
  return done > 0 || progress.required.geschafft > 0 || progress.required.angefangen > 0 ? 'angefangen' : 'offen';
}

/** Symbol für Zählungen eines Fachs (gleiche Regel wie oben). */
export function countsSymbol(c: ProgressCounts): PackageStatus {
  if (c.total > 0 && c.geschafft === c.total) return 'geschafft';
  return c.geschafft > 0 || c.angefangen > 0 ? 'angefangen' : 'offen';
}
