// Pruefungsreflexion (Produktkonzept §14), rein. Alles ueberspringbar, keine Noten, keine
// Ergebnisse, keine Bewertung. Moeglich ab dem Tag der Arbeit – unabhaengig davon, wie viele
// Lernpakete geschafft sind. Ein Datensatz je Arbeit; Speichern ergaenzt (idempotent).

import {
  SCHEMA_VERSIONS,
  type Exam,
  type ExamHelpedOption,
  type ExamNextTimeOption,
  type ExamReflection,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type Rating,
  type ThreeStepAnswer,
} from '../../../types';
import { SMILEYS, isRating, type SmileyId } from '../../profile/logic/rating';
import { isReflectionAvailable } from './queries';

export const EXAM_REFLECTION_INTRO = 'Magst du kurz auf die Arbeit zurückschauen? Du kannst jede Frage überspringen.';
export const EXAM_REFLECTION_NOTE = 'Hier geht es nicht um Noten. Es geht darum, was dir beim Vorbereiten hilft.';
export const EXAM_REFLECTION_SKIP = 'Überspringen';
export const EXAM_REFLECTION_DONE = 'Danke! Das kannst du beim nächsten Mal nutzen.';

export interface SmileyAnswerOption {
  id: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

export interface ChoiceOption<T extends string> {
  id: T;
  label: string;
}

function smileyOptions(labels: Readonly<Record<SmileyId, string>>): SmileyAnswerOption[] {
  return SMILEYS.map((s) => ({ id: s.id, emoji: s.emoji, value: s.value, label: labels[s.id] }));
}

export const THREE_STEP_IDS: readonly ThreeStepAnswer[] = ['ja', 'teilweise', 'nein'];
export const HELPED_OPTION_IDS: readonly ExamHelpedOption[] = [
  'lernplan',
  'kleine-pakete',
  'wiederholen',
  'gemeinsam',
  'uebungsaufgaben',
  'pausen',
  'anderes',
];
export const NEXT_TIME_OPTION_IDS: readonly ExamNextTimeOption[] = [
  'frueher-anfangen',
  'oefter-kurz',
  'mehr-alleine',
  'mehr-nachfragen',
  'genauso',
  'weiss-nicht',
];

/** Alle Fragen mit IDs, Texten und Antwortoptionen (Reihenfolge = Anzeigereihenfolge). */
export const EXAM_REFLECTION_QUESTIONS = {
  feltPrepared: {
    id: 'feltPrepared',
    text: 'Wie gut vorbereitet hast du dich gefühlt?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Nicht so gut', okay: 'Es ging', sehr: 'Gut vorbereitet' }),
  },
  practicedCameUp: {
    id: 'practicedCameUp',
    text: 'Kam vor, was du geübt hast?',
    type: 'drei-stufen',
    options: [
      { id: 'ja', label: 'Ja' },
      { id: 'teilweise', label: 'Teilweise' },
      { id: 'nein', label: 'Eher nicht' },
    ] satisfies ChoiceOption<ThreeStepAnswer>[],
  },
  planHelped: {
    id: 'planHelped',
    text: 'Hat dir dein Lernplan geholfen?',
    type: 'drei-stufen',
    options: [
      { id: 'ja', label: 'Ja' },
      { id: 'teilweise', label: 'Ein bisschen' },
      { id: 'nein', label: 'Eher nicht' },
    ] satisfies ChoiceOption<ThreeStepAnswer>[],
  },
  feltDuring: {
    id: 'feltDuring',
    text: 'Wie hast du dich während der Arbeit gefühlt?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Eher unsicher', okay: 'Es ging', sehr: 'Ganz wohl' }),
  },
  helpedOptions: {
    id: 'helpedOptions',
    text: 'Was hat bei der Vorbereitung geholfen?',
    hint: 'Du kannst mehreres auswählen.',
    type: 'mehrfach',
    options: [
      { id: 'lernplan', label: 'Mein Lernplan' },
      { id: 'kleine-pakete', label: 'Kleine Lernpakete' },
      { id: 'wiederholen', label: 'Wiederholen' },
      { id: 'gemeinsam', label: 'Gemeinsam üben' },
      { id: 'uebungsaufgaben', label: 'Übungsaufgaben' },
      { id: 'pausen', label: 'Pausen' },
      { id: 'anderes', label: 'Etwas anderes' },
    ] satisfies ChoiceOption<ExamHelpedOption>[],
    otherPlaceholder: 'Was war es? (freiwillig)',
  },
  nextTimeChoice: {
    id: 'nextTimeChoice',
    text: 'Was möchtest du beim nächsten Mal anders machen?',
    type: 'einfach',
    options: [
      { id: 'frueher-anfangen', label: 'Früher anfangen' },
      { id: 'oefter-kurz', label: 'Öfter kurz üben' },
      { id: 'mehr-alleine', label: 'Mehr alleine ausprobieren' },
      { id: 'mehr-nachfragen', label: 'Mehr nachfragen' },
      { id: 'genauso', label: 'Mich genauso vorbereiten' },
      { id: 'weiss-nicht', label: 'Das weiß ich noch nicht' },
    ] satisfies ChoiceOption<ExamNextTimeOption>[],
  },
} as const;

export type ExamReflectionQuestionId = keyof typeof EXAM_REFLECTION_QUESTIONS;
export const EXAM_REFLECTION_ORDER: readonly ExamReflectionQuestionId[] = [
  'feltPrepared',
  'practicedCameUp',
  'planHelped',
  'feltDuring',
  'helpedOptions',
  'nextTimeChoice',
];

export const OTHER_TEXT_MAX = 200;

/** Ein Teil der Antworten; undefined = unveraendert, null bzw. [] = Antwort entfernen. */
export interface ExamReflectionPatch {
  feltPrepared?: Rating | null;
  practicedCameUp?: ThreeStepAnswer | null;
  planHelped?: ThreeStepAnswer | null;
  feltDuring?: Rating | null;
  helpedOptions?: readonly ExamHelpedOption[];
  helpedOtherText?: string | null;
  nextTimeChoice?: ExamNextTimeOption | null;
}

export interface ReflectionFieldError {
  field: keyof ExamReflectionPatch | 'exam';
  message: string;
}

export const EXAM_REFLECTION_MESSAGES = {
  tooEarly: 'Zurückschauen kannst du ab dem Tag der Arbeit.',
  invalid: 'Diese Antwort gibt es hier nicht.',
  otherTooLong: `Das ist ein bisschen lang (höchstens ${OTHER_TEXT_MAX} Zeichen).`,
  withdrawn: 'Diese Klassenarbeit steht nicht mehr im Wochenplan.',
} as const;

/** Deterministische ID: ein Datensatz je Arbeit. */
export function examReflectionId(examId: Id): Id {
  return `pruefungsreflexion:${examId}`;
}

export function emptyExamReflection(examId: Id, date: IsoDate, now: IsoDateTime): ExamReflection {
  return {
    id: examReflectionId(examId),
    schemaVersion: SCHEMA_VERSIONS.examReflection,
    createdAt: now,
    updatedAt: now,
    examId,
    date,
    feltPrepared: null,
    whatHelped: null,
    nextTime: null,
    practicedCameUp: null,
    planHelped: null,
    feltDuring: null,
    helpedOptions: [],
    helpedOtherText: null,
    nextTimeChoice: null,
  };
}

const isThreeStep = (v: unknown): v is ThreeStepAnswer => (THREE_STEP_IDS as readonly unknown[]).includes(v);
const isHelped = (v: unknown): v is ExamHelpedOption => (HELPED_OPTION_IDS as readonly unknown[]).includes(v);
const isNextTime = (v: unknown): v is ExamNextTimeOption => (NEXT_TIME_OPTION_IDS as readonly unknown[]).includes(v);

export type MergeReflectionResult = { ok: true; reflection: ExamReflection; changed: boolean } | { ok: false; errors: ReflectionFieldError[] };

/**
 * Legt die Reflexion an bzw. ergaenzt sie. Nur angegebene Felder aendern sich; ein leerer
 * Patch auf eine bestehende Reflexion aendert nichts (idempotent). Unabhaengig von Paketen.
 */
export function mergeExamReflection(
  existing: ExamReflection | undefined,
  exam: Exam,
  patch: ExamReflectionPatch,
  today: IsoDate,
  now: IsoDateTime,
): MergeReflectionResult {
  const errors: ReflectionFieldError[] = [];
  if (!existing && !isReflectionAvailable(exam, today)) return { ok: false, errors: [{ field: 'exam', message: EXAM_REFLECTION_MESSAGES.tooEarly }] };
  const base: ExamReflection = existing ?? emptyExamReflection(exam.id, today, now);
  const next: ExamReflection = { ...base };

  const rating = (field: 'feltPrepared' | 'feltDuring') => {
    const v = patch[field];
    if (v === undefined) return;
    if (v !== null && !isRating(v)) errors.push({ field, message: EXAM_REFLECTION_MESSAGES.invalid });
    else next[field] = v;
  };
  const three = (field: 'practicedCameUp' | 'planHelped') => {
    const v = patch[field];
    if (v === undefined) return;
    if (v !== null && !isThreeStep(v)) errors.push({ field, message: EXAM_REFLECTION_MESSAGES.invalid });
    else next[field] = v;
  };
  rating('feltPrepared');
  rating('feltDuring');
  three('practicedCameUp');
  three('planHelped');

  if (patch.helpedOptions !== undefined) {
    if (!patch.helpedOptions.every(isHelped)) errors.push({ field: 'helpedOptions', message: EXAM_REFLECTION_MESSAGES.invalid });
    else next.helpedOptions = HELPED_OPTION_IDS.filter((id) => patch.helpedOptions?.includes(id));
  }
  if (patch.helpedOtherText !== undefined) {
    const text = (patch.helpedOtherText ?? '').trim();
    if (text.length > OTHER_TEXT_MAX) errors.push({ field: 'helpedOtherText', message: EXAM_REFLECTION_MESSAGES.otherTooLong });
    else next.helpedOtherText = text === '' ? null : text;
  }
  // Der Freitext gehoert zu „Etwas anderes“: ohne diese Auswahl wird er nicht aufbewahrt.
  if (!(next.helpedOptions ?? []).includes('anderes')) next.helpedOtherText = null;

  if (patch.nextTimeChoice !== undefined) {
    if (patch.nextTimeChoice !== null && !isNextTime(patch.nextTimeChoice)) errors.push({ field: 'nextTimeChoice', message: EXAM_REFLECTION_MESSAGES.invalid });
    else next.nextTimeChoice = patch.nextTimeChoice;
  }
  if (errors.length) return { ok: false, errors };

  const changed = !existing || JSON.stringify({ ...next, updatedAt: '' }) !== JSON.stringify({ ...base, updatedAt: '' });
  return { ok: true, reflection: changed ? { ...next, updatedAt: now } : base, changed };
}

/** Wurde mindestens eine Frage beantwortet? */
export function hasAnyAnswer(r: ExamReflection): boolean {
  return (
    r.feltPrepared != null ||
    r.practicedCameUp != null ||
    r.planHelped != null ||
    r.feltDuring != null ||
    (r.helpedOptions?.length ?? 0) > 0 ||
    r.nextTimeChoice != null ||
    (r.whatHelped ?? '').trim() !== '' ||
    (r.nextTime ?? '').trim() !== ''
  );
}
