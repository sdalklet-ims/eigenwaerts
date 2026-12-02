// Gruppierung fuer die Aufgaben-Ansicht: nach Fach, Pflicht und freiwillig getrennt.

import type { AssignmentPackage, Subject, WeeklyAssignment } from '../../../types';
import { packagesOf } from './packages';
import { findSubject } from './subjects';

export interface PackageItem {
  pkg: AssignmentPackage;
  assignment: WeeklyAssignment;
}

export interface SubjectGroup {
  /** Anzeigename (Subject.name, sonst Schreibweise im Plan). */
  subjectName: string;
  subject: Subject | null;
  items: PackageItem[];
}

export interface GroupedPackages {
  required: SubjectGroup[];
  optional: SubjectGroup[];
}

/**
 * Gruppiert Pakete nach Fach; innerhalb eines Fachs nach Aufgabe (Abgabedatum, ID) und
 * Paketreihenfolge. Pflicht/freiwillig richtet sich nach dem Paket.
 */
export function groupPackagesBySubject(
  packages: readonly AssignmentPackage[],
  assignments: readonly WeeklyAssignment[],
  subjects: readonly Subject[],
): GroupedPackages {
  const byId = new Map(assignments.map((a) => [a.id, a]));
  const sortedAssignments = [...assignments].sort(
    (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.id.localeCompare(b.id),
  );
  const rank = new Map(sortedAssignments.map((a, i) => [a.id, i]));
  const ordered: PackageItem[] = [];
  for (const a of sortedAssignments) {
    for (const pkg of packagesOf(packages, a.id)) ordered.push({ pkg, assignment: a });
  }
  // Pakete ohne bekannte Aufgabe tauchen nicht auf (koennen nicht sinnvoll angezeigt werden).
  void byId;
  void rank;

  const build = (required: boolean): SubjectGroup[] => {
    const groups = new Map<string, SubjectGroup>();
    for (const item of ordered) {
      if (item.pkg.required !== required) continue;
      const subject = findSubject(subjects, item.assignment.subject) ?? null;
      const key = subject?.id ?? `name:${item.assignment.subject.trim().toLocaleLowerCase('de')}`;
      const group = groups.get(key) ?? { subjectName: subject?.name ?? item.assignment.subject.trim(), subject, items: [] };
      group.items.push(item);
      groups.set(key, group);
    }
    return [...groups.values()].sort((x, y) => x.subjectName.localeCompare(y.subjectName, 'de'));
  };
  return { required: build(true), optional: build(false) };
}
