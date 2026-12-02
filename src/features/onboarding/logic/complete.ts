// Abschluss des Onboardings als reine Planung: was wird geschrieben?
// Idempotent: ein zweiter Abschluss mit demselben Entwurf erzeugt keine Dopplungen
// (Faecher werden ueber alle Schreibweisen wiedergefunden, der Lernprofil-Schnappschuss
// des Onboardings hat eine feste ID und wird nie ueberschrieben).
// Keine Auswertung, keine Klassifizierung, keine Anpassung von Plan oder Schwierigkeit.

import {
  SCHEMA_VERSIONS,
  type AppSettings,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LearningProfileSnapshot,
  type OnboardingDraft,
  type Subject,
  type SubjectAssessment,
  type UserProfile,
} from '../../../types';
import { nextSubjectColor, shortNameFromName, subjectColorVar, subjectKey } from '../../homework/logic/subjects';
import {
  checkAge,
  checkGrade,
  checkInterests,
  cleanAssessments,
  cleanText,
  emptyProfile,
  isAvatarId,
  validateAvatarImage,
  withProfileDefaults,
  withSettingsDefaults,
} from '../../profile/logic';
import { findSubjectForChoice } from './draft';

/** Feste ID des Schnappschusses aus dem Onboarding (spaetere Wiederholungen bekommen eigene IDs). */
export const ONBOARDING_SNAPSHOT_ID = 'lernprofil:onboarding';

export interface CompletionInput {
  draft: OnboardingDraft;
  profile: UserProfile | undefined;
  settings: AppSettings | undefined;
  subjects: readonly Subject[];
  /** Gibt es den Onboarding-Schnappschuss schon? */
  hasOnboardingSnapshot: boolean;
  now: IsoDateTime;
  today: IsoDate;
  makeId: (prefix: string) => Id;
}

export interface CompletionPlan {
  profile: UserProfile;
  settings: AppSettings;
  /** Neue oder geaenderte Faecher (unveraenderte fehlen). */
  subjectWrites: Subject[];
  /** Fach-ID je Auswahl-Schluessel im Entwurf. */
  subjectIds: Record<string, Id>;
  /** null = nichts beantwortet oder schon vorhanden. */
  snapshot: LearningProfileSnapshot | null;
}

function mergeNames(...lists: ReadonlyArray<readonly string[]>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const n of lists.flat()) {
    const clean = cleanText(n);
    const key = subjectKey(clean);
    if (clean === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function planCompletion(input: CompletionInput): CompletionPlan {
  const { draft, now, today, makeId } = input;

  // ------------------------------------------------------------- Profil
  const base = input.profile ? withProfileDefaults(input.profile) : emptyProfile(now);
  const age = checkAge(draft.age);
  const grade = checkGrade(draft.grade);
  const interests = checkInterests(draft.interests);
  const profile: UserProfile = {
    ...base,
    firstName: cleanText(draft.firstName ?? ''),
    age: age.ok ? age.value : base.age ?? null,
    grade: grade.ok ? grade.value : base.grade,
    interests: interests.ok ? interests.value : base.interests,
    avatar: isAvatarId(draft.avatar) ? draft.avatar : null,
    avatarImage: draft.avatarImage && validateAvatarImage(draft.avatarImage).ok ? draft.avatarImage : null,
    onboardingCompletedAt: base.onboardingCompletedAt ?? now,
    updatedAt: now,
  };

  // ------------------------------------------------------- Einstellungen
  const storedSettings = withSettingsDefaults(input.settings, now);
  const settings: AppSettings = {
    ...storedSettings,
    accentColor: draft.accentColor ?? storedSettings.accentColor ?? null,
    onboardingDraft: null,
    updatedAt: now,
  };

  // -------------------------------------------------------------- Faecher
  const all: Subject[] = [...input.subjects];
  const writes = new Map<Id, Subject>();
  const subjectIds: Record<string, Id> = {};
  for (const choice of draft.subjects) {
    const existing = findSubjectForChoice(all, choice);
    if (existing) {
      const importNames = mergeNames(existing.importNames, [choice.name], choice.importNames);
      const color = choice.color ? subjectColorVar(choice.color) : existing.color;
      const changed =
        existing.archived || color !== existing.color || JSON.stringify(importNames) !== JSON.stringify(existing.importNames);
      const next: Subject = changed ? { ...existing, importNames, color, archived: false, updatedAt: now } : existing;
      if (changed) {
        writes.set(next.id, next);
        all.splice(all.indexOf(existing), 1, next);
      }
      subjectIds[choice.key] = existing.id;
      continue;
    }
    const created: Subject = {
      id: makeId('fach'),
      schemaVersion: SCHEMA_VERSIONS.subject,
      createdAt: now,
      updatedAt: now,
      name: cleanText(choice.name),
      shortName: choice.shortName ?? shortNameFromName(choice.name),
      color: choice.color ? subjectColorVar(choice.color) : nextSubjectColor(all),
      icon: null,
      importNames: mergeNames([choice.name], choice.importNames),
      archived: false,
    };
    all.push(created);
    writes.set(created.id, created);
    subjectIds[choice.key] = created.id;
  }

  // ------------------------------------------------ Lernprofil-Schnappschuss
  const assessments = cleanAssessments(draft.learning);
  const subjectAssessments: SubjectAssessment[] = draft.subjects
    .filter((c) => c.rating !== null && subjectIds[c.key])
    .map((c) => ({ subjectId: subjectIds[c.key] as Id, value: c.rating as NonNullable<typeof c.rating> }));
  const snapshot: LearningProfileSnapshot | null =
    input.hasOnboardingSnapshot || (assessments.length === 0 && subjectAssessments.length === 0)
      ? null
      : {
          id: ONBOARDING_SNAPSHOT_ID,
          schemaVersion: SCHEMA_VERSIONS.learningProfileSnapshot,
          createdAt: now,
          updatedAt: now,
          date: today,
          assessments,
          subjectAssessments,
          note: null,
        };

  return { profile, settings, subjectWrites: [...writes.values()], subjectIds, snapshot };
}
