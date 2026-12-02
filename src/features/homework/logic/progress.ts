// Sachliche Fortschrittstexte (Produktkonzept §16). Nur konkrete Zahlen von Paketen –
// kein Prozent, keine Seiten- oder Minutensummen (unterschiedlich grosse Pakete sind kein
// Leistungsmass), kein Lob-Uebermass. Freiwillige Pakete werden getrennt gezaehlt und
// beeinflussen den Abschlussstatus der Pflichtaufgaben nie.
//
// Fach-Komposita: fuer gaengige Faecher geschlossen („Mathepakete“, „Deutschpakete“),
// sonst mit Bindestrich am Fachnamen („Sachunterricht-Pakete“) – das ist immer korrekt
// und braucht keine Fugen-Regeln.

import type { AssignmentPackage, WeeklyAssignment } from '../../../types';

export interface ProgressCounts {
  total: number;
  geschafft: number;
  angefangen: number;
  offen: number;
}

export interface SubjectProgress {
  subject: string;
  required: ProgressCounts;
  optional: ProgressCounts;
}

export interface WeekProgress {
  /** Nur Pflichtpakete. */
  required: ProgressCounts;
  /** Nur freiwillige Pakete. */
  optional: ProgressCounts;
  /** Pflichtaufgaben (nicht gestrichen) und wie viele davon vollstaendig geschafft sind. */
  requiredAssignments: { total: number; done: number };
  bySubject: SubjectProgress[];
}

/** Geschlossene Komposita fuer gaengige Faecher (Schreibweise im Plan → Wortstamm). */
const COMPOUND_STEMS: Readonly<Record<string, string>> = {
  mathematik: 'Mathe',
  mathe: 'Mathe',
  deutsch: 'Deutsch',
  englisch: 'Englisch',
  kunst: 'Kunst',
  musik: 'Musik',
  sport: 'Sport',
  religion: 'Religions',
};

/** „Mathepaket“ / „Mathepakete“ / „Mathepaketen“ bzw. „Sachunterricht-Paket…“. */
export function subjectPackageNoun(subject: string, form: 'singular' | 'plural' | 'dativPlural'): string {
  const ending = form === 'singular' ? 'paket' : form === 'plural' ? 'pakete' : 'paketen';
  const name = subject.trim();
  const stem = COMPOUND_STEMS[name.toLowerCase()];
  if (stem) return `${stem}${ending}`;
  if (name === '') return `P${ending.slice(1)}`;
  return `${name}-P${ending.slice(1)}`;
}

function emptyCounts(): ProgressCounts {
  return { total: 0, geschafft: 0, angefangen: 0, offen: 0 };
}

function add(c: ProgressCounts, p: Pick<AssignmentPackage, 'status'>): void {
  c.total++;
  c[p.status]++;
}

/**
 * Zaehlt Pakete einer Woche. Pakete gestrichener Aufgaben (withdrawn) und Pakete ohne
 * bekannte Aufgabe zaehlen nicht mit. Pflicht/freiwillig kommt vom Paket.
 */
export function computeWeekProgress(
  packages: readonly AssignmentPackage[],
  assignments: readonly WeeklyAssignment[],
): WeekProgress {
  const byId = new Map(assignments.map((a) => [a.id, a]));
  const required = emptyCounts();
  const optional = emptyCounts();
  const subjects = new Map<string, SubjectProgress>();
  const perAssignment = new Map<string, { total: number; done: number }>();

  for (const p of packages) {
    const a = byId.get(p.assignmentId);
    if (!a || a.withdrawn) continue;
    const s = subjects.get(a.subject) ?? { subject: a.subject, required: emptyCounts(), optional: emptyCounts() };
    subjects.set(a.subject, s);
    if (p.required) {
      add(required, p);
      add(s.required, p);
    } else {
      add(optional, p);
      add(s.optional, p);
    }
    const pa = perAssignment.get(a.id) ?? { total: 0, done: 0 };
    pa.total++;
    if (p.status === 'geschafft') pa.done++;
    perAssignment.set(a.id, pa);
  }

  const requiredAssignments = { total: 0, done: 0 };
  for (const a of assignments) {
    if (!a.required || a.withdrawn) continue;
    requiredAssignments.total++;
    const pa = perAssignment.get(a.id);
    if (pa && pa.total > 0 && pa.done === pa.total) requiredAssignments.done++;
  }

  return {
    required,
    optional,
    requiredAssignments,
    bySubject: [...subjects.values()].sort((x, y) => x.subject.localeCompare(y.subject, 'de')),
  };
}

/** „3 von 5 Mathepaketen geschafft“ (null, wenn es keine Pakete gibt). */
export function doneOfTotalText(subject: string, counts: ProgressCounts): string | null {
  if (counts.total === 0) return null;
  const noun = subjectPackageNoun(subject, counts.total === 1 ? 'singular' : 'dativPlural');
  return `${counts.geschafft} von ${counts.total} ${noun} geschafft`;
}

/** „Noch 2 Deutschpakete offen“ (alles, was nicht geschafft ist); null ohne Pakete. */
export function remainingText(subject: string, counts: ProgressCounts): string | null {
  if (counts.total === 0) return null;
  const remaining = counts.total - counts.geschafft;
  if (remaining === 0) {
    return counts.total === 1
      ? `${subjectPackageNoun(subject, 'singular')} geschafft`
      : `Alle ${counts.total} ${subjectPackageNoun(subject, 'plural')} geschafft`;
  }
  return `Noch ${remaining} ${subjectPackageNoun(subject, remaining === 1 ? 'singular' : 'plural')} offen`;
}

/** Freiwillige Pakete, getrennt: „1 von 2 freiwilligen Paketen geschafft“. */
export function optionalText(counts: ProgressCounts): string | null {
  if (counts.total === 0) return null;
  const noun = counts.total === 1 ? 'freiwilligen Paket' : 'freiwilligen Paketen';
  return `${counts.geschafft} von ${counts.total} ${noun} geschafft`;
}

export const ALL_REQUIRED_DONE_TEXT = 'Alle Pflichtaufgaben dieser Woche bearbeitet';

/**
 * Wochensatz zu den Pflichtaufgaben. Keine Pflichtaufgaben → null (keine Daten, keine Aussage).
 * Freiwillige Pakete spielen hier keine Rolle.
 */
export function weekRequiredText(progress: WeekProgress): string | null {
  const { total, done } = progress.requiredAssignments;
  if (total === 0) return null;
  if (done === total) return ALL_REQUIRED_DONE_TEXT;
  const open = total - done;
  return open === 1 ? 'Noch 1 Pflichtaufgabe offen' : `Noch ${open} Pflichtaufgaben offen`;
}

export function allRequiredDone(progress: WeekProgress): boolean {
  return progress.requiredAssignments.total > 0 && progress.requiredAssignments.done === progress.requiredAssignments.total;
}
