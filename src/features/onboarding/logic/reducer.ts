// Reiner Zustandsautomat des Onboardings: vor/zurueck, ueberspringen, Eingaben.
// Ungueltige Eingaben aendern nichts und setzen nur eine freundliche Meldung (`notice`).
// Die Antworten veraendern nie den Ablauf, den Plan oder irgendeine Schwierigkeit.

import type {
  OnboardingDraft,
  OnboardingStepId,
  OnboardingSubjectChoice,
  Rating,
  SelfAssessmentDimension,
} from '../../../types';
import { subjectColorVar } from '../../homework/logic/subjects';
import {
  MAX_INTERESTS,
  PROFILE_MESSAGES,
  SETTINGS_MESSAGES,
  checkAge,
  checkFirstName,
  checkGrade,
  checkInterests,
  cleanAssessments,
  cleanText,
  isAccentColor,
  isAvatarId,
  isRating,
  isSelfAssessmentDimension,
  validateAvatarImage,
} from '../../profile/logic';
import { CUSTOM_SUBJECT, INTRO_FIELDS, ONBOARDING_STEP_IDS, SUBJECT_SUGGESTIONS, isOnboardingStepId, stepIndex } from './content';
import { choiceFromSuggestion, choiceMatches, customChoice, emptyDraft, suggestionFor } from './draft';

export interface OnboardingState {
  draft: OnboardingDraft;
  /** Freundliche Meldung zur letzten Aktion (z.B. ungueltige Eingabe), sonst null. */
  notice: string | null;
}

export type OnboardingAction =
  | { type: 'weiter' }
  | { type: 'zurueck' }
  | { type: 'ueberspringen' }
  | { type: 'alles-ueberspringen' }
  | { type: 'gehe-zu'; stepId: OnboardingStepId }
  | { type: 'wiederherstellen'; draft: OnboardingDraft }
  | { type: 'vorname'; value: string }
  | { type: 'alter'; value: number | string | null }
  | { type: 'klasse'; value: number | string | null }
  | { type: 'interesse-umschalten'; label: string }
  | { type: 'interesse-hinzufuegen'; label: string }
  | { type: 'interesse-entfernen'; label: string }
  | { type: 'fach-umschalten'; key: string }
  | { type: 'fach-hinzufuegen'; name: string }
  | { type: 'fach-entfernen'; key: string }
  | { type: 'fach-bewerten'; key: string; value: Rating | null }
  | { type: 'fach-farbe'; key: string; color: string | null }
  | { type: 'lernfrage'; dimension: SelfAssessmentDimension; value: Rating | null }
  | { type: 'lieblingsfarbe'; color: string | null }
  | { type: 'avatar'; avatar: string | null }
  | { type: 'profilbild'; dataUrl: string | null };

export const MAX_SUBJECT_NAME_LENGTH = 30;

export function initialOnboardingState(draft: OnboardingDraft = emptyDraft()): OnboardingState {
  return { draft, notice: null };
}

const lastStep = ONBOARDING_STEP_IDS[ONBOARDING_STEP_IDS.length - 1] as OnboardingStepId;

function stepAfter(id: OnboardingStepId): OnboardingStepId | null {
  return ONBOARDING_STEP_IDS[stepIndex(id) + 1] ?? null;
}

function stepBefore(id: OnboardingStepId): OnboardingStepId | null {
  const i = stepIndex(id);
  return i > 0 ? (ONBOARDING_STEP_IDS[i - 1] ?? null) : null;
}

function withDraft(state: OnboardingState, patch: Partial<OnboardingDraft>): OnboardingState {
  return { draft: { ...state.draft, ...patch }, notice: null };
}

function reject(state: OnboardingState, message: string): OnboardingState {
  return { draft: state.draft, notice: message };
}

/** Auf den naechsten Schritt oder (nach dem letzten) in „bereit zum Abschluss“. */
function advance(state: OnboardingState, skipped: boolean): OnboardingState {
  const d = state.draft;
  if (d.readyToComplete) return { ...state, notice: null };
  const current = d.stepId;
  const skippedSteps = skipped
    ? [...new Set([...d.skippedSteps, current])]
    : d.skippedSteps.filter((s) => s !== current);
  const next = stepAfter(current);
  return withDraft(state, next ? { stepId: next, skippedSteps } : { skippedSteps, readyToComplete: true });
}

function updateSubject(
  state: OnboardingState,
  key: string,
  patch: (c: OnboardingSubjectChoice) => OnboardingSubjectChoice,
): OnboardingState {
  if (!state.draft.subjects.some((c) => c.key === key)) return reject(state, 'Dieses Fach ist gerade nicht ausgewählt.');
  return withDraft(state, { subjects: state.draft.subjects.map((c) => (c.key === key ? patch(c) : c)) });
}

function addInterest(state: OnboardingState, label: string): OnboardingState {
  const text = cleanText(typeof label === 'string' ? label : '');
  if (text === '') return { ...state, notice: null };
  if (state.draft.interests.length >= MAX_INTERESTS) return reject(state, PROFILE_MESSAGES.interests);
  const checked = checkInterests([...state.draft.interests, text]);
  if (!checked.ok) return reject(state, checked.message);
  return withDraft(state, { interests: checked.value });
}

export function onboardingReducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  const d = state.draft;
  switch (action.type) {
    case 'weiter':
      if (!d.readyToComplete && d.stepId === 'kennenlernen' && cleanText(d.firstName) === '') {
        // Nur ein Hinweis; „Ueberspringen“ fuehrt trotzdem weiter.
        return reject(state, INTRO_FIELDS.firstName.missing);
      }
      return advance(state, false);
    case 'ueberspringen':
      return advance(state, true);
    case 'zurueck': {
      if (d.readyToComplete) return withDraft(state, { readyToComplete: false, stepId: lastStep });
      const prev = stepBefore(d.stepId);
      return prev ? withDraft(state, { stepId: prev }) : { ...state, notice: null };
    }
    case 'alles-ueberspringen': {
      const rest = ONBOARDING_STEP_IDS.slice(stepIndex(d.stepId));
      return withDraft(state, {
        readyToComplete: true,
        stepId: lastStep,
        skippedSteps: [...new Set([...d.skippedSteps, ...(d.readyToComplete ? [] : rest)])],
      });
    }
    case 'gehe-zu':
      if (!isOnboardingStepId(action.stepId)) return { ...state, notice: null };
      return withDraft(state, { stepId: action.stepId, readyToComplete: false });
    case 'wiederherstellen':
      return { draft: action.draft, notice: null };

    case 'vorname': {
      const c = checkFirstName(action.value);
      if (!c.ok) return reject(state, c.message);
      // Beim Tippen den Text so lassen (Leerzeichen zwischen Vor- und Spitzname), nur begrenzen.
      return withDraft(state, { firstName: typeof action.value === 'string' ? action.value : '' });
    }
    case 'alter': {
      const c = checkAge(action.value);
      return c.ok ? withDraft(state, { age: c.value }) : reject(state, c.message);
    }
    case 'klasse': {
      const c = checkGrade(action.value);
      return c.ok ? withDraft(state, { grade: c.value }) : reject(state, c.message);
    }

    case 'interesse-umschalten': {
      const key = cleanText(action.label ?? '').toLocaleLowerCase('de');
      if (d.interests.some((i) => i.toLocaleLowerCase('de') === key)) {
        return withDraft(state, { interests: d.interests.filter((i) => i.toLocaleLowerCase('de') !== key) });
      }
      return addInterest(state, action.label);
    }
    case 'interesse-hinzufuegen':
      return addInterest(state, action.label);
    case 'interesse-entfernen': {
      const key = cleanText(action.label ?? '').toLocaleLowerCase('de');
      return withDraft(state, { interests: d.interests.filter((i) => i.toLocaleLowerCase('de') !== key) });
    }

    case 'fach-umschalten': {
      if (d.subjects.some((c) => c.key === action.key)) {
        return withDraft(state, { subjects: d.subjects.filter((c) => c.key !== action.key) });
      }
      const suggestion = SUBJECT_SUGGESTIONS.find((s) => s.key === action.key);
      if (!suggestion) return reject(state, 'Dieses Fach gibt es hier nicht.');
      return withDraft(state, { subjects: [...d.subjects, choiceFromSuggestion(suggestion)] });
    }
    case 'fach-hinzufuegen': {
      const name = cleanText(typeof action.name === 'string' ? action.name : '');
      if (name === '') return { ...state, notice: null };
      if (name.length > MAX_SUBJECT_NAME_LENGTH) return reject(state, CUSTOM_SUBJECT.tooLong);
      if (d.subjects.some((c) => choiceMatches(c, name))) return reject(state, CUSTOM_SUBJECT.exists);
      // „Mathematik“ eingetippt → derselbe Vorschlag wie „Mathe“ (kein Doppel-Fach).
      const suggestion = suggestionFor(name);
      const choice = suggestion ? choiceFromSuggestion(suggestion) : customChoice(name);
      if (d.subjects.some((c) => c.key === choice.key)) return reject(state, CUSTOM_SUBJECT.exists);
      return withDraft(state, { subjects: [...d.subjects, choice] });
    }
    case 'fach-entfernen':
      return withDraft(state, { subjects: d.subjects.filter((c) => c.key !== action.key) });
    case 'fach-bewerten':
      if (action.value !== null && !isRating(action.value)) return reject(state, 'Bitte tipp auf einen Smiley.');
      return updateSubject(state, action.key, (c) => ({ ...c, rating: action.value }));
    case 'fach-farbe':
      if (action.color !== null && !isAccentColor(action.color)) return reject(state, SETTINGS_MESSAGES.accent);
      return updateSubject(state, action.key, (c) => ({ ...c, color: action.color === null ? null : subjectColorVar(action.color) }));

    case 'lernfrage': {
      if (!isSelfAssessmentDimension(action.dimension)) return { ...state, notice: null };
      if (action.value !== null && !isRating(action.value)) return reject(state, 'Bitte tipp auf einen Smiley.');
      const rest = d.learning.filter((a) => a.dimension !== action.dimension);
      const learning = action.value === null ? rest : cleanAssessments([...rest, { dimension: action.dimension, value: action.value }]);
      return withDraft(state, { learning });
    }

    case 'lieblingsfarbe':
      if (action.color !== null && !isAccentColor(action.color)) return reject(state, SETTINGS_MESSAGES.accent);
      return withDraft(state, { accentColor: action.color === null ? null : subjectColorVar(action.color) });
    case 'avatar':
      if (action.avatar !== null && !isAvatarId(action.avatar)) return reject(state, PROFILE_MESSAGES.avatar);
      return withDraft(state, { avatar: action.avatar });
    case 'profilbild': {
      if (action.dataUrl === null) return withDraft(state, { avatarImage: null });
      const c = validateAvatarImage(action.dataUrl);
      return c.ok ? withDraft(state, { avatarImage: c.value }) : reject(state, c.message);
    }
  }
  return state;
}

/** Fortschritt fuer die Anzeige („Schritt 2 von 5“) – eine sachliche Zahl, nichts weiter. */
export function stepProgress(draft: OnboardingDraft): { current: number; total: number } {
  return { current: stepIndex(draft.stepId) + 1, total: ONBOARDING_STEP_IDS.length };
}
