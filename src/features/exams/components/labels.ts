import type { SelfAssessmentValue } from './types';

/** Beschriftungen der Selbsteinschätzung (😕, 😐, 😊 in dieser Reihenfolge). */
export const SELF_ASSESSMENT_LABELS: [string, string, string] = [
  'Muss ich noch üben',
  'Kann ich teilweise',
  'Kann ich schon gut',
];

export const SELF_ASSESSMENT_FACES: Readonly<Record<SelfAssessmentValue, string>> = {
  1: '😕',
  3: '😐',
  5: '😊',
};

export const SELF_ASSESSMENT_TEXT: Readonly<Record<SelfAssessmentValue, string>> = {
  1: SELF_ASSESSMENT_LABELS[0],
  3: SELF_ASSESSMENT_LABELS[1],
  5: SELF_ASSESSMENT_LABELS[2],
};

export const EXAMS_EMPTY_TEXT = 'Gerade sind keine Klassenarbeiten angekündigt.';
