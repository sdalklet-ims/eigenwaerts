// Lernprofil-Verlauf: jede Wiederholung ist ein neuer Schnappschuss mit Datum.
// Ein Schnappschuss enthaelt nur die beantworteten Fragen; nichts wird ueberschrieben.

import { SCHEMA_VERSIONS, type IsoDate, type LearningProfileSnapshot, type SelfAssessment, type SubjectAssessment } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { cleanAssessments, cleanSubjectAssessments, cleanText, isIsoDate, sortSnapshotsNewestFirst } from '../logic';
import { STORAGE_MESSAGE } from './profile';

export const HISTORY_MESSAGES = {
  date: 'Das Datum fehlt oder ist nicht lesbar.',
  empty: 'Es gibt noch keine Antwort zum Speichern. Das ist in Ordnung.',
} as const;

export type SnapshotResult = { ok: true; snapshot: LearningProfileSnapshot } | { ok: false; message: string };

/** Speichert einen neuen Schnappschuss (immer eine neue ID, nie ueberschreibend). */
export async function addSnapshot(
  db: EigenwaertsDatabase,
  date: IsoDate,
  assessments: readonly SelfAssessment[],
  subjectAssessments: readonly SubjectAssessment[] = [],
  options: ServiceOptions & { note?: string | null } = {},
): Promise<SnapshotResult> {
  if (!isIsoDate(date)) return { ok: false, message: HISTORY_MESSAGES.date };
  const a = cleanAssessments(assessments);
  const s = cleanSubjectAssessments(subjectAssessments);
  if (a.length === 0 && s.length === 0) return { ok: false, message: HISTORY_MESSAGES.empty };
  const { clock, makeId } = resolveContext(options);
  const now = clock();
  const note = typeof options.note === 'string' && cleanText(options.note) !== '' ? cleanText(options.note) : null;
  const snapshot: LearningProfileSnapshot = {
    id: makeId('lernprofil'),
    schemaVersion: SCHEMA_VERSIONS.learningProfileSnapshot,
    createdAt: now,
    updatedAt: now,
    date,
    assessments: a,
    subjectAssessments: s,
    note,
  };
  try {
    const tx = db.transaction('learningProfiles', 'readwrite');
    // add statt put: eine vorhandene ID wird nie ueberschrieben.
    await tx.store.add(snapshot);
    await tx.done;
  } catch {
    return { ok: false, message: STORAGE_MESSAGE };
  }
  return { ok: true, snapshot };
}

/** Alle Schnappschuesse, neueste zuerst. */
export async function listSnapshots(db: EigenwaertsDatabase): Promise<LearningProfileSnapshot[]> {
  return sortSnapshotsNewestFirst(await db.getAll('learningProfiles'));
}

export async function latestSnapshot(db: EigenwaertsDatabase): Promise<LearningProfileSnapshot | null> {
  return (await listSnapshots(db))[0] ?? null;
}
