// Fragen zu „Wie ich lerne“: je Dimension eine kindgerechte Frage mit drei Antworten.
// Die Antworten beschreiben nur, wie es dem Kind gerade geht. Es gibt keine richtige
// oder falsche Antwort, keine Auswertung und keine automatische Anpassung von Plan oder
// Schwierigkeit (verbindliches Prinzip). Hilfe holen ist nie negativ.

import { SELF_ASSESSMENT_DIMENSIONS, type Rating, type SelfAssessmentDimension } from '../../../types';
import { SMILEYS, type SmileyId } from './rating';

export interface LearningQuestion {
  dimension: SelfAssessmentDimension;
  question: string;
  /** Antworttexte zu 😕 / 😐 / 😊. */
  answers: Readonly<Record<SmileyId, string>>;
}

/** Fragetexte fuer alle Dimensionen (auch die, die das Onboarding nicht stellt). */
export const LEARNING_QUESTIONS: Readonly<Record<SelfAssessmentDimension, LearningQuestion>> = {
  'hausaufgaben-gern': {
    dimension: 'hausaufgaben-gern',
    question: 'Machst du gerne Hausaufgaben?',
    answers: { 'nicht-so': 'Nicht so gerne', okay: 'Mal so, mal so', sehr: 'Ja, gerne' },
  },
  dranbleiben: {
    dimension: 'dranbleiben',
    question: 'Kannst du gut bei einer Aufgabe bleiben?',
    answers: { 'nicht-so': 'Das ist oft schwer', okay: 'Manchmal', sehr: 'Ja, meistens' },
  },
  'alleine-arbeiten': {
    dimension: 'alleine-arbeiten',
    question: 'Kannst du deine Hausaufgaben gut alleine machen?',
    answers: { 'nicht-so': 'Oft mit Hilfe', okay: 'Manchmal alleine', sehr: 'Meistens alleine' },
  },
  anfangen: {
    dimension: 'anfangen',
    question: 'Weißt du, womit du anfangen möchtest?',
    answers: { 'nicht-so': 'Oft nicht', okay: 'Manchmal', sehr: 'Meistens schon' },
  },
  einteilen: {
    dimension: 'einteilen',
    question: 'Fällt es dir leicht, deine Aufgaben einzuteilen?',
    answers: { 'nicht-so': 'Eher schwer', okay: 'Mal so, mal so', sehr: 'Eher leicht' },
  },
  'zeit-einschaetzen': {
    dimension: 'zeit-einschaetzen',
    question: 'Weißt du vorher, wie lange eine Aufgabe ungefähr dauert?',
    answers: { 'nicht-so': 'Eher nicht', okay: 'Manchmal', sehr: 'Meistens' },
  },
  ordnung: {
    dimension: 'ordnung',
    question: 'Findest du deine Sachen für die Hausaufgaben schnell?',
    answers: { 'nicht-so': 'Eher nicht', okay: 'Manchmal', sehr: 'Meistens' },
  },
  'hilfe-holen': {
    dimension: 'hilfe-holen',
    question: 'Fragst du nach Hilfe, wenn du sie brauchst?',
    answers: { 'nicht-so': 'Eher selten', okay: 'Manchmal', sehr: 'Ja, meistens' },
  },
  pausen: {
    dimension: 'pausen',
    question: 'Machst du eine Pause, wenn du eine brauchst?',
    answers: { 'nicht-so': 'Eher selten', okay: 'Manchmal', sehr: 'Ja, meistens' },
  },
};

/** Die fuenf Fragen aus dem Onboarding (Produktkonzept §8), in dieser Reihenfolge. */
export const ONBOARDING_LEARNING_DIMENSIONS: readonly SelfAssessmentDimension[] = [
  'hausaufgaben-gern',
  'dranbleiben',
  'alleine-arbeiten',
  'anfangen',
  'einteilen',
];

export function isSelfAssessmentDimension(value: unknown): value is SelfAssessmentDimension {
  return typeof value === 'string' && (SELF_ASSESSMENT_DIMENSIONS as readonly string[]).includes(value);
}

export interface LearningAnswerOption {
  smiley: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

/** Drei Antworten (mit Smiley und Rating) zu einer Frage. */
export function learningAnswerOptions(dimension: SelfAssessmentDimension): LearningAnswerOption[] {
  const q = LEARNING_QUESTIONS[dimension];
  return SMILEYS.map((s) => ({ smiley: s.id, emoji: s.emoji, value: s.value, label: q.answers[s.id] }));
}

/** Sortierreihenfolge der Dimensionen: zuerst die Onboarding-Fragen, dann die uebrigen. */
export function dimensionOrder(dimension: SelfAssessmentDimension): number {
  const i = ONBOARDING_LEARNING_DIMENSIONS.indexOf(dimension);
  return i >= 0 ? i : ONBOARDING_LEARNING_DIMENSIONS.length + SELF_ASSESSMENT_DIMENSIONS.indexOf(dimension);
}
