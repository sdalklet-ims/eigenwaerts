// Entwurf (Zwischenstand) des Onboardings: Anlegen, Vorbelegen, sicheres Einlesen.

import type {
  AppSettings,
  OnboardingDraft,
  OnboardingSubjectChoice,
  Subject,
  UserProfile,
} from '../../../types';
import { findSubject, shortNameFromName, subjectKey } from '../../homework/logic/subjects';
import {
  checkAge,
  checkFirstName,
  checkGrade,
  checkInterests,
  cleanAssessments,
  isAccentColor,
  isAvatarId,
  isRating,
  validateAvatarImage,
} from '../../profile/logic';
import { SUBJECT_SUGGESTIONS, isOnboardingStepId, type SubjectSuggestion } from './content';

export function emptyDraft(): OnboardingDraft {
  return {
    version: 1,
    stepId: 'kennenlernen',
    readyToComplete: false,
    skippedSteps: [],
    firstName: '',
    age: null,
    grade: null,
    interests: [],
    subjects: [],
    learning: [],
    accentColor: null,
    avatar: null,
    avatarImage: null,
    updatedAt: null,
  };
}

export function choiceFromSuggestion(s: SubjectSuggestion): OnboardingSubjectChoice {
  return {
    key: s.key,
    name: s.name,
    importNames: [...s.importNames],
    shortName: s.shortName,
    custom: false,
    rating: null,
    color: null,
  };
}

export function customChoice(name: string): OnboardingSubjectChoice {
  const clean = name.replace(/\s+/g, ' ').trim();
  return {
    key: `eigen:${subjectKey(clean)}`,
    name: clean,
    importNames: [clean],
    shortName: shortNameFromName(clean),
    custom: true,
    rating: null,
    color: null,
  };
}

/** Alle Schreibweisen einer Auswahl (Name + importNames). */
export function choiceNames(choice: Pick<OnboardingSubjectChoice, 'name' | 'importNames'>): string[] {
  return [choice.name, ...choice.importNames];
}

/** Passt ein Name zu einer Auswahl (Name oder Schreibweise, Gross-/Kleinschreibung egal)? */
export function choiceMatches(choice: Pick<OnboardingSubjectChoice, 'name' | 'importNames'>, name: string): boolean {
  const key = subjectKey(name);
  return choiceNames(choice).some((n) => subjectKey(n) === key);
}

/** Vorschlag, zu dem ein Name gehoert (z.B. „Mathematik“ → Mathe). */
export function suggestionFor(name: string): SubjectSuggestion | undefined {
  const key = subjectKey(name);
  return SUBJECT_SUGGESTIONS.find((s) => subjectKey(s.name) === key || s.importNames.some((n) => subjectKey(n) === key));
}

/** Vorhandenes Fach, das zu einer Auswahl passt (ueber alle Schreibweisen). */
export function findSubjectForChoice(
  subjects: readonly Subject[],
  choice: Pick<OnboardingSubjectChoice, 'name' | 'importNames'>,
): Subject | undefined {
  for (const n of choiceNames(choice)) {
    const hit = findSubject(subjects, n);
    if (hit) return hit;
  }
  return undefined;
}

export interface DraftSeed {
  profile?: UserProfile | undefined;
  settings?: AppSettings | undefined;
  /** Schon vorhandene Faecher (z.B. aus einem frueheren Wochenplan-Import). */
  subjects?: readonly Subject[];
}

/**
 * Neuer Entwurf, vorbelegt mit dem, was schon da ist: vorhandene (nicht archivierte)
 * Faecher sind ausgewaehlt (zum passenden Vorschlag zusammengefasst), Profilangaben
 * stehen schon drin. Es wird nichts erfunden.
 */
export function createInitialDraft(seed: DraftSeed = {}): OnboardingDraft {
  const draft = emptyDraft();
  const p = seed.profile;
  if (p) {
    draft.firstName = p.firstName ?? '';
    draft.age = p.age ?? null;
    draft.grade = p.grade ?? null;
    draft.interests = [...(p.interests ?? [])];
    draft.avatar = isAvatarId(p.avatar) ? p.avatar : null;
    draft.avatarImage = p.avatarImage ?? null;
  }
  if (seed.settings?.accentColor && isAccentColor(seed.settings.accentColor)) draft.accentColor = seed.settings.accentColor;
  for (const subject of seed.subjects ?? []) {
    if (subject.archived) continue;
    if (draft.subjects.some((c) => [subject.name, ...subject.importNames].some((n) => choiceMatches(c, n)))) continue;
    const suggestion = [subject.name, ...subject.importNames].map(suggestionFor).find(Boolean);
    draft.subjects.push(
      suggestion
        ? choiceFromSuggestion(suggestion)
        : { ...customChoice(subject.name), importNames: [...new Set([subject.name, ...subject.importNames])], shortName: subject.shortName ?? shortNameFromName(subject.name) },
    );
  }
  return draft;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeChoice(value: unknown): OnboardingSubjectChoice | null {
  if (!isRecord(value) || typeof value.name !== 'string' || value.name.trim() === '' || typeof value.key !== 'string') return null;
  const importNames = Array.isArray(value.importNames) ? value.importNames.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : [];
  return {
    key: value.key,
    name: value.name.trim(),
    importNames: importNames.length ? importNames : [value.name.trim()],
    shortName: typeof value.shortName === 'string' ? value.shortName : null,
    custom: value.custom === true,
    rating: isRating(value.rating) ? value.rating : null,
    color: typeof value.color === 'string' && isAccentColor(value.color) ? value.color : null,
  };
}

/**
 * Liest einen gespeicherten Entwurf robust ein: Unbekanntes faellt weg, fehlende Felder
 * bekommen Standards. Kein Entwurf / falsche Version → null. Wirft nie.
 */
export function normalizeDraft(value: unknown): OnboardingDraft | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const d = emptyDraft();
  if (isOnboardingStepId(value.stepId)) d.stepId = value.stepId;
  d.readyToComplete = value.readyToComplete === true;
  if (Array.isArray(value.skippedSteps)) d.skippedSteps = [...new Set(value.skippedSteps.filter(isOnboardingStepId))];
  const name = checkFirstName(value.firstName);
  if (name.ok) d.firstName = name.value;
  const age = checkAge(value.age);
  if (age.ok) d.age = age.value;
  const grade = checkGrade(value.grade);
  if (grade.ok) d.grade = grade.value;
  const interests = checkInterests(Array.isArray(value.interests) ? value.interests : []);
  if (interests.ok) d.interests = interests.value;
  if (Array.isArray(value.subjects)) {
    const seen = new Set<string>();
    for (const raw of value.subjects) {
      const c = normalizeChoice(raw);
      if (c && !seen.has(c.key)) {
        seen.add(c.key);
        d.subjects.push(c);
      }
    }
  }
  d.learning = cleanAssessments(Array.isArray(value.learning) ? value.learning : []);
  d.accentColor = typeof value.accentColor === 'string' && isAccentColor(value.accentColor) ? value.accentColor : null;
  d.avatar = isAvatarId(value.avatar) ? value.avatar : null;
  d.avatarImage = validateAvatarImage(value.avatarImage).ok ? (value.avatarImage as string) : null;
  d.updatedAt = typeof value.updatedAt === 'string' ? value.updatedAt : null;
  return d;
}
