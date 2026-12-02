// Lernprofil-Verlauf: Schnappschuesse mit Datum, nur beantwortete Fragen, nie ueberschrieben.
// Gegenueberstellungen sind neutral (Produktkonzept §21): sie zeigen vorher/nachher und
// ob sich die Antwort geaendert hat – ohne Richtung, ohne Wertung, ohne "besser"/"schlechter".

import type {
  Id,
  IsoDate,
  LearningProfileSnapshot,
  Rating,
  SelfAssessment,
  SelfAssessmentDimension,
  Subject,
  SubjectAssessment,
} from '../../../types';
import { dimensionOrder, isSelfAssessmentDimension, LEARNING_QUESTIONS } from './questions';
import { isRating } from './rating';

const ISO_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Nur gueltige, beantwortete Fragen; je Dimension die letzte Angabe; feste Reihenfolge. */
export function cleanAssessments(input: readonly unknown[] | null | undefined): SelfAssessment[] {
  const byDim = new Map<SelfAssessmentDimension, Rating>();
  for (const item of input ?? []) {
    const a = item as Partial<SelfAssessment> | null;
    if (a && isSelfAssessmentDimension(a.dimension) && isRating(a.value)) byDim.set(a.dimension, a.value);
  }
  return [...byDim.entries()]
    .sort(([x], [y]) => dimensionOrder(x) - dimensionOrder(y))
    .map(([dimension, value]) => ({ dimension, value }));
}

export function cleanSubjectAssessments(input: readonly unknown[] | null | undefined): SubjectAssessment[] {
  const bySubject = new Map<Id, Rating>();
  for (const item of input ?? []) {
    const a = item as Partial<SubjectAssessment> | null;
    if (a && typeof a.subjectId === 'string' && a.subjectId !== '' && isRating(a.value)) bySubject.set(a.subjectId, a.value);
  }
  return [...bySubject.entries()].map(([subjectId, value]) => ({ subjectId, value }));
}

/** Neueste zuerst (Datum, bei gleichem Datum Anlagezeit). */
export function sortSnapshotsNewestFirst(snapshots: readonly LearningProfileSnapshot[]): LearningProfileSnapshot[] {
  return [...snapshots].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
}

/**
 * Juengste Antwort je Dimension ueber alle Schnappschuesse (weil ein Schnappschuss nur
 * die damals beantworteten Fragen enthaelt). Mit Datum der Antwort.
 */
export function latestAnswers(
  snapshots: readonly LearningProfileSnapshot[],
): Array<SelfAssessment & { date: IsoDate; snapshotId: Id }> {
  const seen = new Map<SelfAssessmentDimension, SelfAssessment & { date: IsoDate; snapshotId: Id }>();
  for (const s of sortSnapshotsNewestFirst(snapshots)) {
    for (const a of s.assessments) if (!seen.has(a.dimension)) seen.set(a.dimension, { ...a, date: s.date, snapshotId: s.id });
  }
  return [...seen.values()].sort((x, y) => dimensionOrder(x.dimension) - dimensionOrder(y.dimension));
}

export interface AssessmentComparison {
  dimension: SelfAssessmentDimension;
  frage: string;
  /** null = damals nicht beantwortet. */
  vorher: Rating | null;
  nachher: Rating | null;
  /** Nur ob sich die Antwort unterscheidet – keine Richtung, keine Wertung. */
  geaendert: boolean;
}

type AssessmentSource = Pick<LearningProfileSnapshot, 'assessments'> | readonly SelfAssessment[] | null | undefined;

function assessmentsOf(source: AssessmentSource): SelfAssessment[] {
  if (!source) return [];
  return cleanAssessments(Array.isArray(source) ? source : (source as Pick<LearningProfileSnapshot, 'assessments'>).assessments);
}

/**
 * Neutrale Gegenueberstellung zweier Selbsteinschaetzungen je Dimension (nur Dimensionen,
 * die in mindestens einem der beiden beantwortet wurden). Es wird nichts abgeleitet.
 */
export function compareAssessments(frueher: AssessmentSource, spaeter: AssessmentSource): AssessmentComparison[] {
  const before = new Map(assessmentsOf(frueher).map((a) => [a.dimension, a.value]));
  const after = new Map(assessmentsOf(spaeter).map((a) => [a.dimension, a.value]));
  const dims = [...new Set([...before.keys(), ...after.keys()])].sort((x, y) => dimensionOrder(x) - dimensionOrder(y));
  return dims.map((dimension) => {
    const vorher = before.get(dimension) ?? null;
    const nachher = after.get(dimension) ?? null;
    return { dimension, frage: LEARNING_QUESTIONS[dimension].question, vorher, nachher, geaendert: vorher !== nachher };
  });
}

export interface SubjectAssessmentComparison {
  subjectId: Id;
  /** Fachname (auch archivierte Faecher), sonst "Fach". */
  fach: string;
  vorher: Rating | null;
  nachher: Rating | null;
  geaendert: boolean;
}

/** Neutrale Gegenueberstellung der Fach-Einschaetzungen. */
export function compareSubjectAssessments(
  frueher: Pick<LearningProfileSnapshot, 'subjectAssessments'> | null | undefined,
  spaeter: Pick<LearningProfileSnapshot, 'subjectAssessments'> | null | undefined,
  subjects: readonly Pick<Subject, 'id' | 'name'>[],
): SubjectAssessmentComparison[] {
  const before = new Map(cleanSubjectAssessments(frueher?.subjectAssessments).map((a) => [a.subjectId, a.value]));
  const after = new Map(cleanSubjectAssessments(spaeter?.subjectAssessments).map((a) => [a.subjectId, a.value]));
  const name = (id: Id) => subjects.find((s) => s.id === id)?.name ?? 'Fach';
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((subjectId) => {
      const vorher = before.get(subjectId) ?? null;
      const nachher = after.get(subjectId) ?? null;
      return { subjectId, fach: name(subjectId), vorher, nachher, geaendert: vorher !== nachher };
    })
    .sort((a, b) => a.fach.localeCompare(b.fach, 'de'));
}
