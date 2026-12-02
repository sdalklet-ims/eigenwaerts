// Faecher anlegen (nur fehlende, Name wie im Plan) und Farbe aendern.

import type { Id, Subject, WeekId } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { isSubjectColor, planMissingSubjects, subjectColorVar } from '../logic';
import { resolveContext, type ServiceOptions } from './context';

/**
 * Legt fuer alle Aufgaben (optional nur einer Woche) fehlende Subject-Datensaetze an.
 * Bestehende Faecher (auch Farben, die das Kind gewaehlt hat) bleiben unveraendert.
 */
export async function ensureSubjects(
  db: EigenwaertsDatabase,
  options: ServiceOptions & { weekId?: WeekId } = {},
): Promise<Subject[]> {
  const { clock, makeId } = resolveContext(options);
  const tx = db.transaction(['assignments', 'subjects'], 'readwrite');
  const assignmentStore = tx.objectStore('assignments');
  const [assignments, subjects] = await Promise.all([
    options.weekId ? assignmentStore.index('byWeek').getAll(options.weekId) : assignmentStore.getAll(),
    tx.objectStore('subjects').getAll(),
  ]);
  const created = planMissingSubjects(subjects, assignments, clock(), makeId);
  for (const s of created) await tx.objectStore('subjects').put(s);
  await tx.done;
  return created;
}

export type SubjectColorResult = { ok: true; subject: Subject } | { ok: false; message: string };

/** Das Kind waehlt eine andere Farbe (eine der Pastellfarben aus dem Designsystem). */
export async function setSubjectColor(
  db: EigenwaertsDatabase,
  subjectId: Id,
  color: string,
  options: ServiceOptions = {},
): Promise<SubjectColorResult> {
  if (!isSubjectColor(color)) return { ok: false, message: 'Diese Farbe gibt es hier nicht.' };
  const { clock } = resolveContext(options);
  const tx = db.transaction('subjects', 'readwrite');
  const subject = await tx.store.get(subjectId);
  if (!subject) {
    await tx.done;
    return { ok: false, message: 'Dieses Fach gibt es nicht mehr.' };
  }
  const next: Subject = { ...subject, color: subjectColorVar(color), updatedAt: clock() };
  await tx.store.put(next);
  await tx.done;
  return { ok: true, subject: next };
}
