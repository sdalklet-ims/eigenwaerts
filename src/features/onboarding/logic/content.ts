// Inhalte des Onboardings als reine Daten (Produktkonzept §8). Kurze, freundliche Saetze.
// Jeder Schritt ist ueberspringbar; nur der Vorname wird ausdruecklich erbeten, aber auch
// ohne ihn laeuft alles. Alle Antworten lassen sich spaeter unter „Ich“ aendern.

import type { OnboardingStepId } from '../../../types';
import {
  ACCENT_COLORS,
  AVATARS,
  ONBOARDING_LEARNING_DIMENSIONS,
  LEARNING_QUESTIONS,
  learningAnswerOptions,
  subjectRatingOptions,
} from '../../profile/logic';

export interface OnboardingStep {
  id: OnboardingStepId;
  number: number;
  title: string;
  intro: string;
  /** Hinweis, dass man den Schritt auslassen kann. */
  skipLabel: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'kennenlernen',
    number: 1,
    title: 'Hallo!',
    intro: 'Ich möchte dich ein bisschen kennenlernen.',
    skipLabel: 'Später',
  },
  {
    id: 'interessen',
    number: 2,
    title: 'Was machst du gerne?',
    intro: 'Tipp alles an, was dir Spaß macht.',
    skipLabel: 'Überspringen',
  },
  {
    id: 'faecher',
    number: 3,
    title: 'Deine Schulfächer',
    intro: 'Welche Fächer hast du? Du kannst auch zeigen, wie du sie findest.',
    skipLabel: 'Überspringen',
  },
  {
    id: 'lernen',
    number: 4,
    title: 'Wie ich lerne',
    intro: 'Hier gibt es kein Richtig und kein Falsch. Du kannst jede Frage auslassen.',
    skipLabel: 'Überspringen',
  },
  {
    id: 'gestaltung',
    number: 5,
    title: 'So soll es aussehen',
    intro: 'Such dir deine Farbe und dein Bild aus.',
    skipLabel: 'Überspringen',
  },
];

export const ONBOARDING_STEP_IDS: readonly OnboardingStepId[] = ONBOARDING_STEPS.map((s) => s.id);

export function isOnboardingStepId(value: unknown): value is OnboardingStepId {
  return typeof value === 'string' && (ONBOARDING_STEP_IDS as readonly string[]).includes(value);
}

export function stepIndex(id: OnboardingStepId): number {
  return ONBOARDING_STEP_IDS.indexOf(id);
}

// --------------------------------------------------------------- Schritt 1

export const INTRO_FIELDS = {
  firstName: {
    label: 'Wie heißt du?',
    hint: 'Dein Vorname oder dein Spitzname.',
    placeholder: 'Vorname',
    /** Freundlicher Hinweis bei „Weiter“ ohne Namen (Ueberspringen geht trotzdem). */
    missing: 'Wie darf ich dich nennen? Du kannst auch „Später“ tippen.',
  },
  age: { label: 'Wie alt bist du?', hint: 'Das musst du nicht sagen.' },
  grade: { label: 'In welche Klasse gehst du?', hint: 'Das musst du nicht sagen.' },
} as const;

/** Auswahl fuer Klassen (Grundschule); andere Zahlen sind ueber die Eingabe moeglich. */
export const GRADE_OPTIONS: readonly number[] = [1, 2, 3, 4];
export const AGE_OPTIONS: readonly number[] = [6, 7, 8, 9, 10, 11];

// --------------------------------------------------------------- Schritt 2

export interface InterestOption {
  id: string;
  label: string;
  emoji: string;
}

export const INTEREST_OPTIONS: readonly InterestOption[] = [
  { id: 'spielen', label: 'Spielen', emoji: '🎲' },
  { id: 'tanzen', label: 'Tanzen', emoji: '💃' },
  { id: 'malen', label: 'Malen', emoji: '🎨' },
  { id: 'basteln', label: 'Basteln', emoji: '✂️' },
  { id: 'bauen', label: 'Bauen', emoji: '🧱' },
  { id: 'sport', label: 'Sport', emoji: '⚽' },
  { id: 'lesen', label: 'Lesen', emoji: '📚' },
  { id: 'musik', label: 'Musik', emoji: '🎵' },
  { id: 'freunde', label: 'Freunde treffen', emoji: '👫' },
  { id: 'tiere', label: 'Tiere', emoji: '🐾' },
  { id: 'playmobil', label: 'Playmobil', emoji: '🏰' },
];

export const CUSTOM_INTEREST = {
  label: 'Noch etwas anderes?',
  placeholder: 'Zum Beispiel Schwimmen',
  add: 'Dazu',
  emoji: '⭐',
} as const;

/** Symbol zu einem gespeicherten Interesse (eigene bekommen ⭐). */
export function interestEmoji(label: string): string {
  const key = label.trim().toLocaleLowerCase('de');
  return INTEREST_OPTIONS.find((o) => o.label.toLocaleLowerCase('de') === key)?.emoji ?? CUSTOM_INTEREST.emoji;
}

// --------------------------------------------------------------- Schritt 3

export interface SubjectSuggestion {
  key: string;
  name: string;
  shortName: string;
  emoji: string;
  /**
   * Schreibweisen im Wochenplan, die zu diesem Fach gehoeren. Damit passt z.B. „Mathe“
   * zu importierten „Mathematik“-Aufgaben, ohne dass ein zweites Fach entsteht.
   */
  importNames: readonly string[];
}

export const SUBJECT_SUGGESTIONS: readonly SubjectSuggestion[] = [
  { key: 'mathe', name: 'Mathe', shortName: 'MA', emoji: '🔢', importNames: ['Mathe', 'Mathematik'] },
  { key: 'deutsch', name: 'Deutsch', shortName: 'DE', emoji: '📖', importNames: ['Deutsch'] },
  { key: 'sachunterricht', name: 'Sachunterricht', shortName: 'SU', emoji: '🌱', importNames: ['Sachunterricht', 'Sachkunde', 'HSU'] },
  { key: 'englisch', name: 'Englisch', shortName: 'EN', emoji: '💬', importNames: ['Englisch'] },
  { key: 'kunst', name: 'Kunst', shortName: 'KU', emoji: '🖌️', importNames: ['Kunst', 'Kunsterziehung'] },
  { key: 'musik', name: 'Musik', shortName: 'MU', emoji: '🎶', importNames: ['Musik'] },
  { key: 'sport', name: 'Sport', shortName: 'SP', emoji: '🤸', importNames: ['Sport'] },
  { key: 'religion-ethik', name: 'Religion/Ethik', shortName: 'RE', emoji: '🕊️', importNames: ['Religion/Ethik', 'Religion', 'Ethik'] },
];

export const CUSTOM_SUBJECT = {
  label: 'Noch ein Fach?',
  placeholder: 'Name des Fachs',
  add: 'Dazu',
  exists: 'Dieses Fach ist schon dabei.',
  tooLong: 'Der Name ist etwas zu lang.',
} as const;

export const SUBJECT_RATING = {
  question: 'Wie findest du das Fach?',
  options: subjectRatingOptions(),
} as const;

// --------------------------------------------------------------- Schritt 4

export const LEARNING_STEP_QUESTIONS = ONBOARDING_LEARNING_DIMENSIONS.map((dimension) => ({
  dimension,
  question: LEARNING_QUESTIONS[dimension].question,
  options: learningAnswerOptions(dimension),
}));

// --------------------------------------------------------------- Schritt 5

export const DESIGN_TEXTS = {
  color: 'Welche Farbe magst du am liebsten?',
  avatar: 'Welches Tier passt zu dir?',
  ownImage: 'Oder ein eigenes Bild',
  ownImageHint: 'Das Bild bleibt nur auf diesem Gerät.',
  subjectColors: 'Farben für deine Fächer',
} as const;

export const COLOR_OPTIONS = ACCENT_COLORS;
export const AVATAR_OPTIONS = AVATARS;

// ---------------------------------------------------------------- Abschluss

export const FINISH_TEXTS = {
  title: 'Fertig!',
  body: 'Alles, was du gesagt hast, kannst du unter „Ich“ jederzeit ändern.',
  button: 'Los geht’s',
  skipAll: 'Alles überspringen',
} as const;
