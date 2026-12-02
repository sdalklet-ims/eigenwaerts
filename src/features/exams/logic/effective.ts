// Effektive Angaben einer Klassenarbeit und lokale Ergaenzungen (rein).
//
// Entscheidung (docs/entscheidungen.md, Phase 5): Lokale Ergaenzungen liegen im additiven,
// optionalen Feld Exam.local. Der Import-Inhalt (time/topics/notes) wird nie veraendert;
// Revisionen vergleichen nur den Import-Inhalt, und beim Uebernehmen einer Aenderung bleibt
// Exam.local erhalten (storage/importWeek.ts). Es wird nur ERGAENZT, nie ueberschrieben:
// - Uhrzeit: nur eintragbar, solange der Plan keine nennt. Nennt eine spaetere Revision
//   eine Uhrzeit, gilt die des Plans; die eigene bleibt gespeichert (sichtbar als Hinweis).
// - Themen: eigene Themen kommen zu den Themen des Plans dazu (ohne Doppelte).
// - Hinweise: eigener Hinweis steht neben dem Hinweis aus dem Plan.
// Unbekannte Uhrzeit bleibt null – es wird nie eine Uhrzeit oder Dauer erfunden.

import type { Exam, ExamLocalAdditions, IsoDateTime, TimeOfDay } from '../../../types';
import { parseTimeOfDay } from '../../calendar/logic';
import { subjectKey } from '../../homework/logic';

export const EXAM_LIMITS = { subject: 40, title: 60, topic: 40, topics: 20, notes: 300 } as const;

export type ExamTimeSource = 'plan' | 'eigene';

/** Wirksame Uhrzeit: Plan vor eigener Angabe; unbekannt = null. */
export function effectiveTime(exam: Pick<Exam, 'time' | 'local'>): TimeOfDay | null {
  return exam.time ?? exam.local?.time ?? null;
}

/** Woher die wirksame Uhrzeit stammt (null = unbekannt). */
export function effectiveTimeSource(exam: Pick<Exam, 'time' | 'local'>): ExamTimeSource | null {
  if (exam.time) return 'plan';
  return exam.local?.time ? 'eigene' : null;
}

/** Eigene Uhrzeit, die von der Uhrzeit des Plans abweicht (bleibt gespeichert, gilt aber nicht). */
export function shadowedLocalTime(exam: Pick<Exam, 'time' | 'local'>): TimeOfDay | null {
  const own = exam.local?.time ?? null;
  return exam.time && own && own !== exam.time ? own : null;
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

/** Themen ohne Leerraum-Varianten und Doppelte (Gross-/Kleinschreibung egal), Reihenfolge bleibt. */
export function normalizeTopics(topics: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of topics) {
    const clean = cleanText(t);
    const key = subjectKey(clean);
    if (clean === '' || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

/** Themen des Plans, danach eigene Themen (ohne Doppelte). */
export function effectiveTopics(exam: Pick<Exam, 'topics' | 'local'>): string[] {
  return normalizeTopics([...exam.topics, ...(exam.local?.topics ?? [])]);
}

/** Hinweis aus dem Plan und eigener Hinweis getrennt (leere Texte = null). */
export function effectiveNotes(exam: Pick<Exam, 'notes' | 'local'>): { plan: string | null; own: string | null } {
  const plan = cleanText(exam.notes);
  const own = cleanText(exam.local?.notes);
  return { plan: plan === '' ? null : plan, own: own === '' ? null : own };
}

/** Sind die Themen unbekannt (Fall B)? */
export function hasKnownTopics(exam: Pick<Exam, 'topics' | 'local'>): boolean {
  return effectiveTopics(exam).length > 0;
}

/** Findet ein bekanntes Thema (Schreibweise egal) und liefert dessen gespeicherte Schreibweise. */
export function matchTopic(exam: Pick<Exam, 'topics' | 'local'>, topic: string): string | null {
  const key = subjectKey(cleanText(topic));
  return effectiveTopics(exam).find((t) => subjectKey(t) === key) ?? null;
}

export interface ExamFieldError {
  field: 'subject' | 'date' | 'time' | 'title' | 'topics' | 'notes' | 'exam';
  message: string;
}

export const EXAM_FIELD_MESSAGES = {
  time: 'Diese Uhrzeit passt nicht ganz. Schreib sie bitte so: 08:30.',
  timeFromPlan: 'Die Uhrzeit steht schon im Wochenplan.',
  topicTooLong: `Ein Thema darf höchstens ${EXAM_LIMITS.topic} Zeichen haben.`,
  tooManyTopics: `Das sind sehr viele Themen (höchstens ${EXAM_LIMITS.topics}).`,
  notesTooLong: `Der Hinweis ist zu lang (höchstens ${EXAM_LIMITS.notes} Zeichen).`,
  manualOnlyDirect: 'Diese Klassenarbeit hast du selbst eingetragen. Du kannst sie direkt ändern.',
  withdrawn: 'Diese Klassenarbeit steht nicht mehr im Wochenplan.',
} as const;

/** Gueltige Uhrzeit HH:MM (00:00–23:59). */
export function isValidExamTime(value: string): boolean {
  return value !== '24:00' && parseTimeOfDay(value) !== null;
}

function checkTopics(topics: readonly string[], errors: ExamFieldError[]): string[] {
  const clean = normalizeTopics(topics);
  if (clean.some((t) => t.length > EXAM_LIMITS.topic)) errors.push({ field: 'topics', message: EXAM_FIELD_MESSAGES.topicTooLong });
  if (clean.length > EXAM_LIMITS.topics) errors.push({ field: 'topics', message: EXAM_FIELD_MESSAGES.tooManyTopics });
  return clean;
}

export interface LocalAdditionsPatch {
  /** null = eigene Uhrzeit entfernen. */
  time?: TimeOfDay | null;
  /** Ersetzt die eigenen Themen (Themen des Plans bleiben immer). */
  topics?: readonly string[];
  /** null/leer = eigenen Hinweis entfernen. */
  notes?: string | null;
}

export type LocalAdditionsResult = { ok: true; exam: Exam } | { ok: false; errors: ExamFieldError[] };

/**
 * Ergaenzt fehlende Angaben einer importierten Klassenarbeit lokal. Der Import-Inhalt
 * bleibt unveraendert. Eine Uhrzeit kann nur eingetragen werden, solange der Plan keine nennt.
 */
export function applyLocalAdditions(exam: Exam, patch: LocalAdditionsPatch, now: IsoDateTime): LocalAdditionsResult {
  const errors: ExamFieldError[] = [];
  if (exam.source !== 'import') return { ok: false, errors: [{ field: 'exam', message: EXAM_FIELD_MESSAGES.manualOnlyDirect }] };
  const current: ExamLocalAdditions = exam.local ?? { time: null, topics: [], notes: null, updatedAt: now };
  const next: ExamLocalAdditions = { ...current, topics: [...current.topics], updatedAt: now };

  if (patch.time !== undefined) {
    if (patch.time === null) next.time = null;
    else if (exam.time) errors.push({ field: 'time', message: EXAM_FIELD_MESSAGES.timeFromPlan });
    else if (!isValidExamTime(patch.time)) errors.push({ field: 'time', message: EXAM_FIELD_MESSAGES.time });
    else next.time = patch.time;
  }
  if (patch.topics !== undefined) {
    const planKeys = new Set(exam.topics.map((t) => subjectKey(cleanText(t))));
    const own = checkTopics(patch.topics, errors).filter((t) => !planKeys.has(subjectKey(t)));
    if (own.length + exam.topics.length > EXAM_LIMITS.topics) errors.push({ field: 'topics', message: EXAM_FIELD_MESSAGES.tooManyTopics });
    next.topics = own;
  }
  if (patch.notes !== undefined) {
    const notes = (patch.notes ?? '').trim();
    if (notes.length > EXAM_LIMITS.notes) errors.push({ field: 'notes', message: EXAM_FIELD_MESSAGES.notesTooLong });
    next.notes = notes === '' ? null : notes;
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, exam: { ...exam, local: next, updatedAt: now } };
}

/** Fuegt eigene Themen hinzu (Fall B: Themen unbekannt). Bei manuellen Arbeiten direkt in topics. */
export function addTopics(exam: Exam, topics: readonly string[], now: IsoDateTime): LocalAdditionsResult {
  if (exam.source === 'manual') {
    const errors: ExamFieldError[] = [];
    const all = checkTopics([...exam.topics, ...topics], errors);
    if (errors.length) return { ok: false, errors };
    return { ok: true, exam: { ...exam, topics: all, updatedAt: now } };
  }
  return applyLocalAdditions(exam, { topics: [...(exam.local?.topics ?? []), ...topics] }, now);
}
