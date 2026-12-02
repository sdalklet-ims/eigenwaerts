// Onboarding: Entwurf lokal sichern/laden (in AppSettings.onboardingDraft) und abschliessen.
// Alles bleibt in IndexedDB. Wirft nie nach aussen, freundliche Meldungen.

import { APP_SETTINGS_ID, USER_PROFILE_ID, type OnboardingDraft, type Subject, type UserProfile } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { withSettingsDefaults } from '../../profile/logic';
import { createInitialDraft, normalizeDraft, ONBOARDING_SNAPSHOT_ID, planCompletion } from '../logic';

export const ONBOARDING_MESSAGES = {
  storage: 'Das konnte gerade nicht gespeichert werden. Versuch es bitte gleich noch einmal.',
} as const;

/** Gespeicherter Entwurf oder null. */
export async function loadDraft(db: EigenwaertsDatabase): Promise<OnboardingDraft | null> {
  try {
    const settings = await db.get('settings', APP_SETTINGS_ID);
    return normalizeDraft(settings?.onboardingDraft ?? null);
  } catch {
    return null;
  }
}

/** Sichert den Zwischenstand (legt bei Bedarf den Einstellungsdatensatz mit Standards an). */
export async function saveDraft(
  db: EigenwaertsDatabase,
  draft: OnboardingDraft,
  options: ServiceOptions = {},
): Promise<{ ok: true; draft: OnboardingDraft } | { ok: false; message: string }> {
  const { clock } = resolveContext(options);
  const normalized = normalizeDraft(draft);
  if (!normalized) return { ok: false, message: ONBOARDING_MESSAGES.storage };
  try {
    const tx = db.transaction('settings', 'readwrite');
    const now = clock();
    const current = withSettingsDefaults(await tx.store.get(APP_SETTINGS_ID), now);
    const saved = { ...normalized, updatedAt: now };
    await tx.store.put({ ...current, onboardingDraft: saved, updatedAt: now });
    await tx.done;
    return { ok: true, draft: saved };
  } catch {
    return { ok: false, message: ONBOARDING_MESSAGES.storage };
  }
}

export async function clearDraft(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<void> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('settings', 'readwrite');
  const current = await tx.store.get(APP_SETTINGS_ID);
  if (current?.onboardingDraft) await tx.store.put({ ...current, onboardingDraft: null, updatedAt: clock() });
  await tx.done;
}

export async function isOnboardingCompleted(db: EigenwaertsDatabase): Promise<boolean> {
  const profile = await db.get('profile', USER_PROFILE_ID);
  return Boolean(profile?.onboardingCompletedAt);
}

export interface OnboardingStart {
  draft: OnboardingDraft;
  /** true = ein frueherer Zwischenstand wurde wiederhergestellt. */
  resumed: boolean;
  completed: boolean;
}

/** Start oder Wiederaufnahme: vorhandener Entwurf, sonst ein neuer, vorbelegter. */
export async function startOnboarding(db: EigenwaertsDatabase): Promise<OnboardingStart> {
  const [settings, profile, subjects] = await Promise.all([
    db.get('settings', APP_SETTINGS_ID),
    db.get('profile', USER_PROFILE_ID),
    db.getAll('subjects'),
  ]);
  const completed = Boolean(profile?.onboardingCompletedAt);
  const stored = normalizeDraft(settings?.onboardingDraft ?? null);
  if (stored) return { draft: stored, resumed: true, completed };
  return { draft: createInitialDraft({ profile, settings, subjects }), resumed: false, completed };
}

export type CompleteOnboardingResult =
  | {
      ok: true;
      profile: UserProfile;
      subjects: Subject[];
      /** Neu angelegter Lernprofil-Schnappschuss (null = nichts beantwortet oder schon vorhanden). */
      snapshotCreated: boolean;
    }
  | { ok: false; message: string };

/**
 * Schliesst das Onboarding ab – alles in einer Transaktion: Profil, Einstellungen
 * (Lieblingsfarbe, Entwurf geleert), Faecher (ohne Doppel-Faecher) und hoechstens ein
 * Lernprofil-Schnappschuss mit Datum. Idempotent. Keine Auswertung der Antworten.
 */
export async function completeOnboarding(
  db: EigenwaertsDatabase,
  draft: OnboardingDraft,
  options: ServiceOptions = {},
): Promise<CompleteOnboardingResult> {
  const { clock, makeId, today } = resolveContext(options);
  const normalized = normalizeDraft(draft);
  if (!normalized) return { ok: false, message: ONBOARDING_MESSAGES.storage };
  try {
    const tx = db.transaction(['profile', 'settings', 'subjects', 'learningProfiles'], 'readwrite');
    const [profile, settings, subjects, existingSnapshot] = await Promise.all([
      tx.objectStore('profile').get(USER_PROFILE_ID),
      tx.objectStore('settings').get(APP_SETTINGS_ID),
      tx.objectStore('subjects').getAll(),
      tx.objectStore('learningProfiles').get(ONBOARDING_SNAPSHOT_ID),
    ]);
    const plan = planCompletion({
      draft: normalized,
      profile,
      settings,
      subjects,
      hasOnboardingSnapshot: Boolean(existingSnapshot),
      now: clock(),
      today: today(),
      makeId,
    });
    await tx.objectStore('profile').put(plan.profile);
    await tx.objectStore('settings').put(plan.settings);
    for (const s of plan.subjectWrites) await tx.objectStore('subjects').put(s);
    if (plan.snapshot) await tx.objectStore('learningProfiles').add(plan.snapshot);
    const allSubjects = await tx.objectStore('subjects').getAll();
    await tx.done;
    const chosenIds = new Set(Object.values(plan.subjectIds));
    return {
      ok: true,
      profile: plan.profile,
      subjects: allSubjects.filter((s) => chosenIds.has(s.id)),
      snapshotCreated: plan.snapshot !== null,
    };
  } catch {
    return { ok: false, message: ONBOARDING_MESSAGES.storage };
  }
}
