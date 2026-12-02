// Lernpakete fuer Klassenarbeiten (rein). Das Kind legt sie selbst an – es gibt KEINE
// automatischen Vorschlaege oder Pakete (CLAUDE.md §2: keine automatische Lernplanung).
//
// Fall A (Themen bekannt): Das Kind waehlt Themen aus; je gewaehltem Thema entsteht ein Paket.
// Fall B (Themen unbekannt): PROMPT_UNKNOWN_TOPICS, das Kind (oder ein Elternteil) legt frei
// benannte Pakete an und kann eigene Themen ergaenzen.
// Zeitschaetzung wie bei Hausaufgabenpaketen: estimatedAt === null = noch nicht eingeschaetzt;
// eingeplant werden kann nur ein eingeschaetztes Paket (15er-Schritte bis 180 Minuten).

import {
  SCHEMA_VERSIONS,
  type Exam,
  type ExamLearningPackage,
  type Id,
  type IsoDateTime,
  type PackageStatus,
} from '../../../types';
import type { IdFactory } from '../../calendar/logic';
import { ESTIMATE_MESSAGES, PLACEHOLDER_MINUTES, isAllowedEstimate, isEstimated, isPackageStatus } from '../../homework/logic';
import { EXAM_FIELD_MESSAGES, matchTopic, normalizeTopics } from './effective';

/** Frage, wenn die Themen der Arbeit unbekannt sind (Fall B). */
export const PROMPT_UNKNOWN_TOPICS = 'Was möchtest du für diese Arbeit üben?';
/** Frage, wenn Themen bekannt sind (Fall A). */
export const PROMPT_KNOWN_TOPICS = 'Welche Themen möchtest du üben? Du kannst auch eigene Lernpakete anlegen.';
/** Nur Platzhalter-Hinweise im Eingabefeld – werden nie automatisch angelegt. */
export const PACKAGE_IDEA_EXAMPLES: readonly string[] = [
  'Einmaleins wiederholen',
  'Mich abfragen lassen',
  'Übungsaufgaben rechnen',
  'Fehler im Heft anschauen',
  'Wörter üben',
];
export const PACKAGE_IDEA_HINT = 'Zum Beispiel: Einmaleins wiederholen oder Mich abfragen lassen';

export const EXAM_PACKAGE_LIMITS = { title: 60 } as const;

export const EXAM_PACKAGE_MESSAGES = {
  titleMissing: 'Wie soll dein Lernpaket heißen?',
  titleTooLong: `Der Name ist zu lang (höchstens ${EXAM_PACKAGE_LIMITS.title} Zeichen).`,
  unknownTopic: (t: string) => `Das Thema „${t}“ gehört nicht zu dieser Arbeit. Du kannst es zuerst als Thema ergänzen.`,
  invalidMinutes: ESTIMATE_MESSAGES.invalid,
  invalidStatus: 'Diesen Stand gibt es nicht.',
  withdrawn: EXAM_FIELD_MESSAGES.withdrawn,
  reorderMismatch: 'Die Reihenfolge passt nicht zu den Lernpaketen dieser Arbeit.',
  confirmDeletePlanned: 'Dieses Lernpaket ist schon im Kalender eingeplant. Soll es mit seinem Kalendereintrag gelöscht werden?',
} as const;

export type ExamPackageError =
  | { reason: 'title'; message: string }
  | { reason: 'topics'; message: string }
  | { reason: 'invalid_minutes'; message: string }
  | { reason: 'withdrawn'; message: string };

export interface ExamPackageInput {
  title: string;
  /** Teilmenge der bekannten Themen (effectiveTopics); leer ist immer erlaubt. */
  topics?: readonly string[];
  /** Optional sofort einschaetzen (15er-Schritte). Ohne Angabe: noch nicht eingeschaetzt. */
  plannedMinutes?: number;
}

export type BuildPackageResult = { ok: true; pkg: ExamLearningPackage } | { ok: false; error: ExamPackageError };

function cleanTitle(value: string): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function checkTitle(value: string): { ok: true; title: string } | { ok: false; error: ExamPackageError } {
  const title = cleanTitle(value);
  if (title === '') return { ok: false, error: { reason: 'title', message: EXAM_PACKAGE_MESSAGES.titleMissing } };
  if (title.length > EXAM_PACKAGE_LIMITS.title) return { ok: false, error: { reason: 'title', message: EXAM_PACKAGE_MESSAGES.titleTooLong } };
  return { ok: true, title };
}

function checkTopics(exam: Exam, topics: readonly string[]): { ok: true; topics: string[] } | { ok: false; error: ExamPackageError } {
  const result: string[] = [];
  for (const t of normalizeTopics(topics)) {
    const known = matchTopic(exam, t);
    if (!known) return { ok: false, error: { reason: 'topics', message: EXAM_PACKAGE_MESSAGES.unknownTopic(t) } };
    result.push(known);
  }
  return { ok: true, topics: result };
}

/** Naechste freie Reihenfolge-Nummer innerhalb der Arbeit. */
export function nextOrder(packages: readonly Pick<ExamLearningPackage, 'examId' | 'order'>[], examId: Id): number {
  return packages.filter((p) => p.examId === examId).reduce((m, p) => Math.max(m, p.order), -1) + 1;
}

/** Ein frei benanntes Lernpaket. */
export function buildExamPackage(
  exam: Exam,
  input: ExamPackageInput,
  order: number,
  ctx: { now: IsoDateTime; makeId: IdFactory },
): BuildPackageResult {
  if (exam.withdrawn) return { ok: false, error: { reason: 'withdrawn', message: EXAM_PACKAGE_MESSAGES.withdrawn } };
  const title = checkTitle(input.title);
  if (!title.ok) return title;
  const topics = checkTopics(exam, input.topics ?? []);
  if (!topics.ok) return topics;
  const minutes = input.plannedMinutes;
  if (minutes !== undefined && !isAllowedEstimate(minutes)) {
    return { ok: false, error: { reason: 'invalid_minutes', message: EXAM_PACKAGE_MESSAGES.invalidMinutes } };
  }
  return {
    ok: true,
    pkg: {
      id: ctx.makeId('lernpaket'),
      schemaVersion: SCHEMA_VERSIONS.examLearningPackage,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      examId: exam.id,
      title: title.title,
      topics: topics.topics,
      plannedMinutes: minutes ?? PLACEHOLDER_MINUTES,
      estimatedAt: minutes !== undefined ? ctx.now : null,
      status: 'offen',
      order,
      calendarEventId: null,
      completedAt: null,
    },
  };
}

export type BuildPackagesResult = { ok: true; packages: ExamLearningPackage[] } | { ok: false; error: ExamPackageError };

/**
 * Fall A: aus den vom KIND ausgewaehlten Themen je ein Paket (Titel = Thema, noch nicht
 * eingeschaetzt). Leere Auswahl → keine Pakete. Es wird nie etwas vorausgewaehlt.
 */
export function buildPackagesForTopics(
  exam: Exam,
  selectedTopics: readonly string[],
  existing: readonly Pick<ExamLearningPackage, 'examId' | 'order'>[],
  ctx: { now: IsoDateTime; makeId: IdFactory },
): BuildPackagesResult {
  const topics = checkTopics(exam, selectedTopics);
  if (!topics.ok) return topics;
  if (exam.withdrawn && topics.topics.length) return { ok: false, error: { reason: 'withdrawn', message: EXAM_PACKAGE_MESSAGES.withdrawn } };
  let order = nextOrder(existing, exam.id);
  const packages: ExamLearningPackage[] = [];
  for (const topic of topics.topics) {
    const built = buildExamPackage(exam, { title: topic, topics: [topic] }, order++, ctx);
    if (!built.ok) return built;
    packages.push(built.pkg);
  }
  return { ok: true, packages };
}

export type PackageChangeResult = { ok: true; pkg: ExamLearningPackage } | { ok: false; error: ExamPackageError | { reason: 'invalid_status'; message: string } };

export function renameExamPackage(pkg: ExamLearningPackage, title: string, now: IsoDateTime): PackageChangeResult {
  const checked = checkTitle(title);
  if (!checked.ok) return checked;
  if (checked.title === pkg.title) return { ok: true, pkg };
  return { ok: true, pkg: { ...pkg, title: checked.title, updatedAt: now } };
}

/** Themen eines Pakets aendern (nur bekannte Themen der Arbeit). */
export function setExamPackageTopics(pkg: ExamLearningPackage, exam: Exam, topics: readonly string[], now: IsoDateTime): PackageChangeResult {
  const checked = checkTopics(exam, topics);
  if (!checked.ok) return checked;
  return { ok: true, pkg: { ...pkg, topics: checked.topics, updatedAt: now } };
}

/** Zeitschaetzung (15er-Schritte bis 180). */
export function setExamPackageEstimate(pkg: ExamLearningPackage, minutes: number, now: IsoDateTime): PackageChangeResult {
  if (!isAllowedEstimate(minutes)) return { ok: false, error: { reason: 'invalid_minutes', message: EXAM_PACKAGE_MESSAGES.invalidMinutes } };
  return { ok: true, pkg: { ...pkg, plannedMinutes: minutes, estimatedAt: now, updatedAt: now } };
}

export function isExamPackageEstimated(pkg: Pick<ExamLearningPackage, 'estimatedAt' | 'plannedMinutes'>): boolean {
  return isEstimated(pkg);
}

/** Geschaetzte Minuten oder null (noch nicht eingeschaetzt). */
export function examPackageMinutes(pkg: Pick<ExamLearningPackage, 'estimatedAt' | 'plannedMinutes'>): number | null {
  return isEstimated(pkg) ? pkg.plannedMinutes : null;
}

/** offen/angefangen/geschafft; „geschafft“ setzt completedAt, alles andere leert es. */
export function setExamPackageStatus(pkg: ExamLearningPackage, status: PackageStatus, now: IsoDateTime): PackageChangeResult {
  if (!isPackageStatus(status)) return { ok: false, error: { reason: 'invalid_status', message: EXAM_PACKAGE_MESSAGES.invalidStatus } };
  if (pkg.status === status) return { ok: true, pkg };
  return { ok: true, pkg: { ...pkg, status, completedAt: status === 'geschafft' ? now : null, updatedAt: now } };
}

/** Pakete einer Arbeit in Anzeigereihenfolge (order, dann Anlagezeit, dann ID). */
export function examPackagesOf(packages: readonly ExamLearningPackage[], examId: Id): ExamLearningPackage[] {
  return packages
    .filter((p) => p.examId === examId)
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export type ReorderResult = { ok: true; packages: ExamLearningPackage[] } | { ok: false; message: string };

/** Neue Reihenfolge: orderedIds muss genau die Pakete der Arbeit enthalten. Nur geaenderte werden geliefert. */
export function reorderExamPackages(packages: readonly ExamLearningPackage[], examId: Id, orderedIds: readonly Id[], now: IsoDateTime): ReorderResult {
  const own = examPackagesOf(packages, examId);
  const ids = new Set(own.map((p) => p.id));
  if (orderedIds.length !== own.length || new Set(orderedIds).size !== orderedIds.length || orderedIds.some((id) => !ids.has(id))) {
    return { ok: false, message: EXAM_PACKAGE_MESSAGES.reorderMismatch };
  }
  const byId = new Map(own.map((p) => [p.id, p]));
  const changed: ExamLearningPackage[] = [];
  orderedIds.forEach((id, order) => {
    const p = byId.get(id);
    if (p && p.order !== order) changed.push({ ...p, order, updatedAt: now });
  });
  return { ok: true, packages: changed };
}
