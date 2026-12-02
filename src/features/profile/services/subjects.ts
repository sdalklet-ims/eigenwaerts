// Faecher verwalten: anzeigen, hinzufuegen, Farbe aendern, archivieren/zurueckholen.
// Faecher mit Aufgaben oder mit Eintraegen im Lernprofil werden nie geloescht – nur archiviert.

import { SCHEMA_VERSIONS, type Id, type Subject } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { findSubject, nextSubjectColor, shortNameFromName, subjectColorVar, isSubjectColor } from '../../homework/logic/subjects';
import { setSubjectColor as setHomeworkSubjectColor, type SubjectColorResult } from '../../homework/services/subjects';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { cleanText } from '../logic';
import { STORAGE_MESSAGE } from './profile';

export const SUBJECT_MESSAGES = {
  empty: 'Wie heißt das Fach?',
  tooLong: 'Der Name ist etwas zu lang.',
  exists: 'Dieses Fach gibt es schon.',
  missing: 'Dieses Fach gibt es nicht mehr.',
  color: 'Diese Farbe gibt es hier nicht.',
  hasTasks: 'Zu diesem Fach gibt es Aufgaben. Du kannst es ausblenden, dann bleibt alles erhalten.',
  hasHistory: 'Dieses Fach kommt in deinen Antworten vor. Du kannst es ausblenden, dann bleibt alles erhalten.',
} as const;

export const MAX_SUBJECT_NAME = 30;

export type SubjectResult = { ok: true; subject: Subject } | { ok: false; message: string };

/** Faecher alphabetisch; archivierte nur auf Wunsch. */
export async function listSubjects(db: EigenwaertsDatabase, options: { includeArchived?: boolean } = {}): Promise<Subject[]> {
  const all = await db.getAll('subjects');
  return all.filter((s) => options.includeArchived || !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/**
 * Legt ein eigenes Fach an. Passt der Name zu einem vorhandenen Fach (Name oder Schreibweise
 * im Plan), entsteht kein zweites: ein archiviertes wird zurueckgeholt, sonst Hinweis.
 */
export async function addSubject(
  db: EigenwaertsDatabase,
  name: string,
  options: ServiceOptions & { color?: string | null; importNames?: string[] } = {},
): Promise<SubjectResult> {
  const clean = cleanText(typeof name === 'string' ? name : '');
  if (clean === '') return { ok: false, message: SUBJECT_MESSAGES.empty };
  if (clean.length > MAX_SUBJECT_NAME) return { ok: false, message: SUBJECT_MESSAGES.tooLong };
  if (options.color != null && !isSubjectColor(options.color)) return { ok: false, message: SUBJECT_MESSAGES.color };
  const { clock, makeId } = resolveContext(options);
  try {
    const tx = db.transaction('subjects', 'readwrite');
    const subjects = await tx.store.getAll();
    const names = [clean, ...(options.importNames ?? []).map(cleanText).filter(Boolean)];
    const existing = names.map((n) => findSubject(subjects, n)).find(Boolean);
    if (existing) {
      if (!existing.archived) {
        await tx.done;
        return { ok: false, message: SUBJECT_MESSAGES.exists };
      }
      const restored: Subject = { ...existing, archived: false, updatedAt: clock() };
      await tx.store.put(restored);
      await tx.done;
      return { ok: true, subject: restored };
    }
    const now = clock();
    const subject: Subject = {
      id: makeId('fach'),
      schemaVersion: SCHEMA_VERSIONS.subject,
      createdAt: now,
      updatedAt: now,
      name: clean,
      shortName: shortNameFromName(clean),
      color: options.color ? subjectColorVar(options.color) : nextSubjectColor(subjects),
      icon: null,
      importNames: [...new Set(names)],
      archived: false,
    };
    await tx.store.put(subject);
    await tx.done;
    return { ok: true, subject };
  } catch {
    return { ok: false, message: STORAGE_MESSAGE };
  }
}

/** Fachfarbe aendern (eine der Pastellfarben). */
export function setSubjectColor(db: EigenwaertsDatabase, subjectId: Id, color: string, options: ServiceOptions = {}): Promise<SubjectColorResult> {
  return setHomeworkSubjectColor(db, subjectId, color, options);
}

async function setArchived(db: EigenwaertsDatabase, subjectId: Id, archived: boolean, options: ServiceOptions): Promise<SubjectResult> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('subjects', 'readwrite');
  const subject = await tx.store.get(subjectId);
  if (!subject) {
    await tx.done;
    return { ok: false, message: SUBJECT_MESSAGES.missing };
  }
  const next: Subject = subject.archived === archived ? subject : { ...subject, archived, updatedAt: clock() };
  if (next !== subject) await tx.store.put(next);
  await tx.done;
  return { ok: true, subject: next };
}

/** Fach ausblenden: es bleibt mit allen Aufgaben und Antworten erhalten. */
export function archiveSubject(db: EigenwaertsDatabase, subjectId: Id, options: ServiceOptions = {}): Promise<SubjectResult> {
  return setArchived(db, subjectId, true, options);
}

export function restoreSubject(db: EigenwaertsDatabase, subjectId: Id, options: ServiceOptions = {}): Promise<SubjectResult> {
  return setArchived(db, subjectId, false, options);
}

export type DeleteSubjectResult = { ok: true } | { ok: false; message: string; canArchive: boolean };

/**
 * Loescht ein Fach nur, wenn keine Aufgabe dazu passt (Zuordnung wie ueberall per
 * findSubject) und es in keinem Lernprofil-Schnappschuss vorkommt. Sonst: archivieren.
 */
export async function deleteSubject(db: EigenwaertsDatabase, subjectId: Id): Promise<DeleteSubjectResult> {
  const tx = db.transaction(['subjects', 'assignments', 'learningProfiles'], 'readwrite');
  const [subjects, assignments, snapshots] = await Promise.all([
    tx.objectStore('subjects').getAll(),
    tx.objectStore('assignments').getAll(),
    tx.objectStore('learningProfiles').getAll(),
  ]);
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) {
    await tx.done;
    return { ok: true };
  }
  if (assignments.some((a) => findSubject(subjects, a.subject)?.id === subjectId)) {
    await tx.done;
    return { ok: false, message: SUBJECT_MESSAGES.hasTasks, canArchive: true };
  }
  if (snapshots.some((s) => s.subjectAssessments.some((a) => a.subjectId === subjectId))) {
    await tx.done;
    return { ok: false, message: SUBJECT_MESSAGES.hasHistory, canArchive: true };
  }
  await tx.objectStore('subjects').delete(subjectId);
  await tx.done;
  return { ok: true };
}
