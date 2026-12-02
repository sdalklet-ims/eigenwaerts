// Von Hand angelegte Aufgaben (rein): Eingabe pruefen und Datensatz bauen.

import { SCHEMA_VERSIONS, type IsoDate, type IsoDateTime, type WeekId, type WeeklyAssignment } from '../../../types';
import { isoWeekIdOf, mondayOfWeek, parseIsoDate } from '../../../utils/dates';
import type { IdFactory } from '../../calendar/logic';
import { normalizePages, parsePageInput, MAX_PAGES_PER_ASSIGNMENT, MIN_PAGE, MAX_PAGE } from './pages';

export interface ManualAssignmentInput {
  subject: string;
  material?: string | null;
  description?: string;
  /** Liste oder Text wie „24-27, 30“. */
  pages?: readonly number[] | string;
  /** Standard: Pflicht. */
  required?: boolean;
  dueDate?: IsoDate | null;
  /** Woche; ohne Angabe die Woche des Abgabedatums, sonst die heutige. */
  weekId?: WeekId;
}

export interface FieldError {
  field: 'subject' | 'material' | 'description' | 'pages' | 'dueDate' | 'weekId';
  message: string;
}

export type ManualAssignmentResult = { ok: true; assignment: WeeklyAssignment } | { ok: false; errors: FieldError[] };

export const MANUAL_LIMITS = { subject: 40, material: 80, description: 500 } as const;

function clean(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

export function buildManualAssignment(
  input: ManualAssignmentInput,
  ctx: { now: IsoDateTime; today: IsoDate; makeId: IdFactory },
): ManualAssignmentResult {
  const errors: FieldError[] = [];
  const subject = clean(input.subject);
  const material = clean(input.material);
  const description = (input.description ?? '').trim();

  if (subject === '') errors.push({ field: 'subject', message: 'Welches Fach ist es? Schreib das Fach bitte dazu.' });
  else if (subject.length > MANUAL_LIMITS.subject) errors.push({ field: 'subject', message: `Der Fachname ist zu lang (höchstens ${MANUAL_LIMITS.subject} Zeichen).` });
  if (material.length > MANUAL_LIMITS.material) errors.push({ field: 'material', message: `Das Material ist zu lang (höchstens ${MANUAL_LIMITS.material} Zeichen).` });
  if (description.length > MANUAL_LIMITS.description) {
    errors.push({ field: 'description', message: `Die Beschreibung ist zu lang (höchstens ${MANUAL_LIMITS.description} Zeichen).` });
  }

  let pages: number[] = [];
  if (typeof input.pages === 'string') {
    const parsed = parsePageInput(input.pages);
    if (parsed.ok) pages = parsed.pages;
    else errors.push({ field: 'pages', message: parsed.message });
  } else if (input.pages) {
    if (input.pages.some((p) => !Number.isInteger(p) || p < MIN_PAGE || p > MAX_PAGE)) {
      errors.push({ field: 'pages', message: `Seitenzahlen gehen von ${MIN_PAGE} bis ${MAX_PAGE}.` });
    } else pages = normalizePages(input.pages);
    if (pages.length > MAX_PAGES_PER_ASSIGNMENT) errors.push({ field: 'pages', message: 'Das sind sehr viele Seiten.' });
  }

  if (description === '' && material === '' && pages.length === 0) {
    errors.push({ field: 'description', message: 'Was ist zu tun? Schreib kurz dazu, was die Aufgabe ist.' });
  }

  const dueDate = input.dueDate ?? null;
  if (dueDate !== null && !parseIsoDate(dueDate)) errors.push({ field: 'dueDate', message: 'Das Abgabedatum passt nicht ganz.' });

  let weekId: WeekId | null = null;
  if (input.weekId !== undefined) {
    weekId = mondayOfWeek(input.weekId) ? input.weekId : null;
    if (!weekId) errors.push({ field: 'weekId', message: 'Diese Woche gibt es nicht.' });
  } else {
    weekId = (dueDate && parseIsoDate(dueDate) ? isoWeekIdOf(dueDate) : null) ?? isoWeekIdOf(ctx.today);
    if (!weekId) errors.push({ field: 'weekId', message: 'Die Woche konnte nicht bestimmt werden.' });
  }

  if (errors.length > 0 || !weekId) return { ok: false, errors };
  return {
    ok: true,
    assignment: {
      id: ctx.makeId('manuell'),
      schemaVersion: SCHEMA_VERSIONS.weeklyAssignment,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      source: 'manual',
      sourceTaskId: null,
      weekId,
      revision: 0,
      subject,
      material: material === '' ? null : material,
      description,
      pages,
      exercises: [],
      required: input.required ?? true,
      dueDate,
      importedAt: null,
      withdrawn: null,
    },
  };
}
