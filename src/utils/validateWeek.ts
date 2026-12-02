// Validierung von Wochenplan- und Index-Dateien: Schema (ajv) + inhaltliche Pruefungen.
// Wirft nie fuer ungueltige Daten, sondern liefert deutsche Meldungen.

import type { ValidateFunction } from 'ajv';
import weekSchema from '../../schemas/week.schema.json';
import indexSchema from '../../schemas/index.schema.json';
import type { WeekIndexFile, WeekPlanFile } from '../types';
import { daysBetween, isoWeekIdOf } from './dates';
import {
  getAjv,
  issueAt,
  parseJson,
  translateAjvErrors,
  type ValidationIssue,
  type ValidationResult,
} from './validation';

export type { ValidationIssue, ValidationResult } from './validation';

let weekValidator: ValidateFunction<WeekPlanFile> | null = null;
let indexValidator: ValidateFunction<WeekIndexFile> | null = null;

function getWeekValidator(): ValidateFunction<WeekPlanFile> {
  weekValidator ??= getAjv().compile<WeekPlanFile>(weekSchema);
  return weekValidator;
}

function getIndexValidator(): ValidateFunction<WeekIndexFile> {
  indexValidator ??= getAjv().compile<WeekIndexFile>(indexSchema);
  return indexValidator;
}

function result<T>(data: T, errors: ValidationIssue[], warnings: ValidationIssue[]): ValidationResult<T> {
  return errors.length === 0 ? { ok: true, data, errors: [], warnings } : { ok: false, data: null, errors, warnings };
}

function duplicates(ids: string[]): Map<string, number[]> {
  const positions = new Map<string, number[]>();
  ids.forEach((id, i) => positions.set(id, [...(positions.get(id) ?? []), i]));
  return new Map([...positions].filter(([, pos]) => pos.length > 1));
}

function checkWeekSemantics(plan: WeekPlanFile, errors: ValidationIssue[], warnings: ValidationIssue[]): void {
  const span = daysBetween(plan.startDate, plan.endDate);
  if (span !== null && span < 0) {
    errors.push(issueAt(['endDate'], plan, `liegt vor dem Startdatum ${plan.startDate}.`));
  } else if (span !== null && span > 6) {
    errors.push(issueAt(['endDate'], plan, 'Eine Woche darf höchstens 7 Tage umfassen.'));
  }
  for (const field of ['startDate', 'endDate'] as const) {
    const week = isoWeekIdOf(plan[field]);
    if (week !== null && week !== plan.weekId) {
      errors.push(issueAt([field], plan, `${plan[field]} liegt in ${week}, nicht in ${plan.weekId}.`));
    }
  }

  for (const [id, pos] of duplicates(plan.tasks.map((t) => t.id))) {
    for (const i of pos.slice(1)) errors.push(issueAt(['tasks', i, 'id'], plan, `ID „${id}“ kommt mehrfach vor.`));
  }
  for (const [id, pos] of duplicates(plan.exams.map((e) => e.id))) {
    for (const i of pos.slice(1)) errors.push(issueAt(['exams', i, 'id'], plan, `ID „${id}“ kommt mehrfach vor.`));
  }

  plan.tasks.forEach((task, i) => {
    if (!task.id.startsWith(`${plan.weekId}-`)) {
      warnings.push(issueAt(['tasks', i, 'id'], plan, `beginnt nicht mit der Woche ${plan.weekId}.`));
    }
    if (task.dueDate !== null && task.dueDate < plan.startDate) {
      warnings.push(issueAt(['tasks', i, 'dueDate'], plan, 'liegt vor dem Beginn dieser Woche.'));
    }
  });
  plan.exams.forEach((exam, i) => {
    if (exam.date < plan.startDate) {
      warnings.push(issueAt(['exams', i, 'date'], plan, 'liegt vor dem Beginn dieser Woche.'));
    }
  });
}

/** Prueft einen Wochenplan (bereits geparstes JSON). */
export function validateWeek(input: unknown): ValidationResult<WeekPlanFile> {
  const validate = getWeekValidator();
  if (!validate(input)) {
    return { ok: false, data: null, errors: translateAjvErrors(validate.errors, input), warnings: [] };
  }
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  checkWeekSemantics(input, errors, warnings);
  return result(input, errors, warnings);
}

/** Prueft den Wochenplan-Index (public/data/index.json). */
export function validateIndex(input: unknown): ValidationResult<WeekIndexFile> {
  const validate = getIndexValidator();
  if (!validate(input)) {
    return { ok: false, data: null, errors: translateAjvErrors(validate.errors, input), warnings: [] };
  }
  const errors: ValidationIssue[] = [];
  for (const [weekId, pos] of duplicates(input.weeks.map((w) => w.weekId))) {
    for (const i of pos.slice(1)) {
      errors.push(issueAt(['weeks', i, 'weekId'], input, `Woche „${weekId}“ ist mehrfach eingetragen.`));
    }
  }
  input.weeks.forEach((entry, i) => {
    const expected = `weeks/${entry.weekId}.json`;
    if (entry.file !== expected) {
      errors.push(issueAt(['weeks', i, 'file'], input, `passt nicht zur Woche, erwartet „${expected}“.`));
    }
  });
  return result(input, errors, []);
}

/** Wie validateWeek, aber direkt aus JSON-Text (fängt Syntaxfehler ab). */
export function validateWeekText(text: string): ValidationResult<WeekPlanFile> {
  const parsed = parseJson(text);
  return parsed.ok ? validateWeek(parsed.value) : { ok: false, data: null, errors: [parsed.error], warnings: [] };
}

export function validateIndexText(text: string): ValidationResult<WeekIndexFile> {
  const parsed = parseJson(text);
  return parsed.ok ? validateIndex(parsed.value) : { ok: false, data: null, errors: [parsed.error], warnings: [] };
}
