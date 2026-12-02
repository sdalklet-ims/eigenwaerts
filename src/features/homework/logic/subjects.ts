// Faecher: Zuordnung von Schreibweisen im Plan zu Subject-Datensaetzen und Standardfarben.
// Namen werden nie erfunden: ein neues Fach heisst genau so wie im Plan/der Eingabe.
// Farbe ist nie der einzige Unterschied: jedes Fach traegt Name und Kuerzel (shortName).

import { SCHEMA_VERSIONS, type Id, type IsoDateTime, type Subject, type WeeklyAssignment } from '../../../types';

export interface SubjectColor {
  /** CSS-Variable aus tokens.css – so wird sie in Subject.color gespeichert. */
  cssVar: string;
  label: string;
}

/** Pastellfarben aus dem Designsystem in Vergabe-Reihenfolge (rotierend). */
export const SUBJECT_COLORS: readonly SubjectColor[] = [
  { cssVar: '--color-sky', label: 'Himmelblau' },
  { cssVar: '--color-sage', label: 'Salbeigrün' },
  { cssVar: '--color-butter', label: 'Buttergelb' },
  { cssVar: '--color-blossom', label: 'Kirschblüte' },
  { cssVar: '--color-lilac', label: 'Flieder' },
  { cssVar: '--color-apricot', label: 'Apricot' },
];

const ALIASES: Readonly<Record<string, string>> = {
  sky: '--color-sky',
  himmelblau: '--color-sky',
  sage: '--color-sage',
  salbeigruen: '--color-sage',
  'salbeigrün': '--color-sage',
  butter: '--color-butter',
  buttergelb: '--color-butter',
  blossom: '--color-blossom',
  kirschbluete: '--color-blossom',
  'kirschblüte': '--color-blossom',
  lilac: '--color-lilac',
  flieder: '--color-lilac',
  apricot: '--color-apricot',
};

export const DEFAULT_SUBJECT_COLOR = '--color-sky';

/** CSS-Variable fuer ein gespeichertes Subject.color (auch aeltere Kurzformen wie "himmelblau"). */
export function subjectColorVar(color: string | null | undefined): string {
  if (!color) return DEFAULT_SUBJECT_COLOR;
  if (SUBJECT_COLORS.some((c) => c.cssVar === color)) return color;
  return ALIASES[color.trim().toLowerCase()] ?? DEFAULT_SUBJECT_COLOR;
}

export function isSubjectColor(color: string): boolean {
  return SUBJECT_COLORS.some((c) => c.cssVar === color) || color.trim().toLowerCase() in ALIASES;
}

/** Vergleichsschluessel fuer Fachnamen (Gross-/Kleinschreibung und Leerraum egal). */
export function subjectKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
}

/** Passendes Fach zu einer Schreibweise im Plan (Name oder importNames). Archivierte zaehlen mit. */
export function findSubject(subjects: readonly Subject[], name: string): Subject | undefined {
  const key = subjectKey(name);
  return subjects.find((s) => subjectKey(s.name) === key || s.importNames.some((n) => subjectKey(n) === key));
}

/** Fachkuerzel aus der Aufgaben-ID des Plans ("2026-KW49-MA-01" → "MA"), sonst null. */
export function shortNameFromTaskId(sourceTaskId: string | null): string | null {
  if (!sourceTaskId) return null;
  const m = /^\d{4}-KW\d{2}-([A-ZÄÖÜ]{1,6})-\d+$/.exec(sourceTaskId);
  return m?.[1] ?? null;
}

/** Kuerzel aus dem Namen selbst (erste zwei Buchstaben), nur wenn der Plan keins liefert. */
export function shortNameFromName(name: string): string {
  const letters = name.trim().replace(/[^\p{L}]/gu, '');
  return letters.slice(0, 2).toLocaleUpperCase('de') || name.trim().slice(0, 2);
}

/** Naechste Standardfarbe: zuerst eine noch unbenutzte, sonst rotierend. */
export function nextSubjectColor(existing: readonly Pick<Subject, 'color'>[]): string {
  const used = new Set(existing.map((s) => subjectColorVar(s.color)));
  const unused = SUBJECT_COLORS.find((c) => !used.has(c.cssVar));
  if (unused) return unused.cssVar;
  return SUBJECT_COLORS[existing.length % SUBJECT_COLORS.length]?.cssVar ?? DEFAULT_SUBJECT_COLOR;
}

/**
 * Fehlende Faecher fuer die Aufgaben (rein). Reihenfolge: alphabetisch nach Name,
 * damit die Farbvergabe deterministisch ist.
 */
export function planMissingSubjects(
  subjects: readonly Subject[],
  assignments: readonly Pick<WeeklyAssignment, 'subject' | 'sourceTaskId'>[],
  now: IsoDateTime,
  makeId: (prefix: string) => Id,
): Subject[] {
  const firstByKey = new Map<string, Pick<WeeklyAssignment, 'subject' | 'sourceTaskId'>>();
  for (const a of assignments) {
    const name = a.subject.trim();
    if (name === '' || findSubject(subjects, name)) continue;
    const key = subjectKey(name);
    const known = firstByKey.get(key);
    if (!known || (!shortNameFromTaskId(known.sourceTaskId) && shortNameFromTaskId(a.sourceTaskId))) firstByKey.set(key, a);
  }
  const created: Subject[] = [];
  const names = [...firstByKey.values()].sort((x, y) => x.subject.trim().localeCompare(y.subject.trim(), 'de'));
  for (const a of names) {
    const name = a.subject.trim().replace(/\s+/g, ' ');
    created.push({
      id: makeId('fach'),
      schemaVersion: SCHEMA_VERSIONS.subject,
      createdAt: now,
      updatedAt: now,
      name,
      shortName: shortNameFromTaskId(a.sourceTaskId) ?? shortNameFromName(name),
      color: nextSubjectColor([...subjects, ...created]),
      icon: null,
      importNames: [name],
      archived: false,
    });
  }
  return created;
}
