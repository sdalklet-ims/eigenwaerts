// Langfristige Entwicklung (§21): gelegentliche Wiederholung einzelner Onboarding-Fragen,
// „Später“ ohne Druck, neuer Lernprofil-Schnappschuss, neutrale Gegenueberstellung.

import { APP_SETTINGS_ID, type SelfAssessment, type SubjectAssessment } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { cleanAssessments, cleanSubjectAssessments } from '../../profile/logic/history';
import { withSettingsDefaults } from '../../profile/logic/settings';
import { addSnapshot, listSnapshots } from '../../profile/services/history';
import {
  buildDevelopmentView,
  isLearningCheckInDue,
  learningCheckInQuestions,
  type CheckInDue,
  type CheckInQuestion,
  type DevelopmentView,
} from '../logic';

export interface LearningCheckIn extends CheckInDue {
  /** Fragen fuer die Wiederholung (leer, wenn nicht faellig). */
  questions: CheckInQuestion[];
}

/** Ist die Wiederholung faellig, und mit welchen Fragen? Liest nur. */
export async function getLearningCheckIn(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<LearningCheckIn> {
  const today = resolveContext(options).today();
  const [snapshots, settings, subjects] = await Promise.all([listSnapshots(db), db.get('settings', APP_SETTINGS_ID), db.getAll('subjects')]);
  const due = isLearningCheckInDue({ snapshots, postponedOn: settings?.learningCheckInPostponedOn ?? null, today });
  return { ...due, questions: due.due ? learningCheckInQuestions(snapshots, subjects) : [] };
}

/** „Später“: fruehestens nach CHECK_IN_POSTPONE_DAYS Tagen wieder anbieten. */
export async function postponeLearningCheckIn(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<void> {
  const { clock, today } = resolveContext(options);
  const now = clock();
  const tx = db.transaction('settings', 'readwrite');
  const settings = withSettingsDefaults(await tx.store.get(APP_SETTINGS_ID), now);
  await tx.store.put({ ...settings, learningCheckInPostponedOn: today(), updatedAt: now });
  await tx.done;
}

export type SaveCheckInResult =
  | { ok: true; saved: true; snapshotId: string }
  | { ok: true; saved: false }
  | { ok: false; message: string };

/**
 * Antworten der Wiederholung als neuen Schnappschuss (Datum heute) speichern. Nur beantwortete
 * Fragen; ohne jede Antwort wird nichts gespeichert. Fruehere Schnappschuesse bleiben unveraendert.
 */
export async function saveLearningCheckIn(
  db: EigenwaertsDatabase,
  answers: { assessments?: readonly SelfAssessment[]; subjectAssessments?: readonly SubjectAssessment[] },
  options: ServiceOptions = {},
): Promise<SaveCheckInResult> {
  const a = cleanAssessments(answers.assessments ?? []);
  const s = cleanSubjectAssessments(answers.subjectAssessments ?? []);
  if (a.length === 0 && s.length === 0) return { ok: true, saved: false };
  const r = await addSnapshot(db, resolveContext(options).today(), a, s, options);
  return r.ok ? { ok: true, saved: true, snapshotId: r.snapshot.id } : { ok: false, message: r.message };
}

/** Früher/heute je Frage, gruppiert nach getrennten Dimensionen. */
export async function loadDevelopmentView(db: EigenwaertsDatabase): Promise<DevelopmentView> {
  const [snapshots, subjects] = await Promise.all([listSnapshots(db), db.getAll('subjects')]);
  return buildDevelopmentView(snapshots, subjects);
}
