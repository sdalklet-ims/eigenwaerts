// Von Hand eingetragene Klassenarbeiten (rein): Eingabe pruefen, Datensatz bauen, bearbeiten.
// Manuelle Arbeiten sind voll editierbar/loeschbar (repositories.exams.putManual/deleteManual).

import { SCHEMA_VERSIONS, type Exam, type IsoDate, type IsoDateTime, type TimeOfDay } from '../../../types';
import { isoWeekIdOf, parseIsoDate } from '../../../utils/dates';
import type { IdFactory } from '../../calendar/logic';
import { EXAM_FIELD_MESSAGES, EXAM_LIMITS, isValidExamTime, normalizeTopics, type ExamFieldError } from './effective';

export interface ManualExamInput {
  subject: string;
  date: IsoDate;
  /** Ohne Angabe bzw. null = Uhrzeit unbekannt (wird nie erfunden). */
  time?: TimeOfDay | null;
  title: string;
  topics?: readonly string[];
  notes?: string | null;
}

export type ManualExamResult = { ok: true; exam: Exam } | { ok: false; errors: ExamFieldError[] };

function clean(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

interface Checked {
  subject: string;
  date: IsoDate;
  time: TimeOfDay | null;
  title: string;
  topics: string[];
  notes: string | null;
}

function check(input: ManualExamInput): { ok: true; value: Checked } | { ok: false; errors: ExamFieldError[] } {
  const errors: ExamFieldError[] = [];
  const subject = clean(input.subject);
  const title = clean(input.title);
  const notes = (input.notes ?? '').trim();
  if (subject === '') errors.push({ field: 'subject', message: 'Welches Fach ist es? Schreib das Fach bitte dazu.' });
  else if (subject.length > EXAM_LIMITS.subject) errors.push({ field: 'subject', message: `Der Fachname ist zu lang (höchstens ${EXAM_LIMITS.subject} Zeichen).` });
  if (!parseIsoDate(input.date ?? '')) errors.push({ field: 'date', message: 'An welchem Tag ist die Arbeit? Wähl bitte ein Datum.' });
  const time = input.time ?? null;
  if (time !== null && !isValidExamTime(time)) errors.push({ field: 'time', message: EXAM_FIELD_MESSAGES.time });
  if (title === '') errors.push({ field: 'title', message: 'Wie heißt die Arbeit? Zum Beispiel „Mathearbeit“.' });
  else if (title.length > EXAM_LIMITS.title) errors.push({ field: 'title', message: `Der Name ist zu lang (höchstens ${EXAM_LIMITS.title} Zeichen).` });
  const topics = normalizeTopics(input.topics ?? []);
  if (topics.some((t) => t.length > EXAM_LIMITS.topic)) errors.push({ field: 'topics', message: EXAM_FIELD_MESSAGES.topicTooLong });
  if (topics.length > EXAM_LIMITS.topics) errors.push({ field: 'topics', message: EXAM_FIELD_MESSAGES.tooManyTopics });
  if (notes.length > EXAM_LIMITS.notes) errors.push({ field: 'notes', message: EXAM_FIELD_MESSAGES.notesTooLong });
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { subject, date: input.date, time, title, topics, notes: notes === '' ? null : notes } };
}

/** Neue, von Hand eingetragene Klassenarbeit (Woche = Woche des Datums). */
export function buildManualExam(input: ManualExamInput, ctx: { now: IsoDateTime; makeId: IdFactory }): ManualExamResult {
  const checked = check(input);
  if (!checked.ok) return checked;
  const v = checked.value;
  const weekId = isoWeekIdOf(v.date) ?? '';
  return {
    ok: true,
    exam: {
      id: ctx.makeId('pruefung-manuell'),
      schemaVersion: SCHEMA_VERSIONS.exam,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      source: 'manual',
      weekId,
      revision: 0,
      firstWeekId: weekId,
      weekIds: [weekId],
      subject: v.subject,
      date: v.date,
      time: v.time,
      title: v.title,
      topics: v.topics,
      notes: v.notes,
      importedAt: null,
      withdrawn: null,
    },
  };
}

/** Aenderung einer manuellen Klassenarbeit (nicht angegebene Felder bleiben). */
export function updateManualExam(exam: Exam, patch: Partial<ManualExamInput>, now: IsoDateTime): ManualExamResult {
  if (exam.source !== 'manual') {
    return { ok: false, errors: [{ field: 'exam', message: 'Importierte Klassenarbeiten werden nicht direkt geändert. Du kannst fehlende Angaben ergänzen.' }] };
  }
  const checked = check({
    subject: patch.subject ?? exam.subject,
    date: patch.date ?? exam.date,
    time: patch.time !== undefined ? patch.time : exam.time,
    title: patch.title ?? exam.title,
    topics: patch.topics ?? exam.topics,
    notes: patch.notes !== undefined ? patch.notes : exam.notes,
  });
  if (!checked.ok) return checked;
  const v = checked.value;
  const weekId = isoWeekIdOf(v.date) ?? exam.weekId;
  return {
    ok: true,
    exam: { ...exam, ...v, weekId, firstWeekId: weekId, weekIds: [weekId], updatedAt: now },
  };
}
