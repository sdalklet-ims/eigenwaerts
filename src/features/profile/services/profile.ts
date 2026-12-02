// Profil und Einstellungen lesen/aendern. Wirft nie bei ungueltiger Eingabe.

import { APP_SETTINGS_ID, USER_PROFILE_ID, type AppSettings, type UserProfile } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import {
  applyProfilePatch,
  applySettingsPatch,
  emptyProfile,
  withProfileDefaults,
  withSettingsDefaults,
  type ProfileField,
  type ProfilePatch,
  type SettingsField,
  type SettingsPatch,
} from '../logic';

export const STORAGE_MESSAGE = 'Das konnte gerade nicht gespeichert werden. Versuch es bitte gleich noch einmal.';

/** Profil (mit Standards fuer aeltere Datensaetze) oder null, wenn es noch keins gibt. */
export async function getProfile(db: EigenwaertsDatabase): Promise<UserProfile | null> {
  const stored = await createRepositories(db).profile.get();
  return stored ? withProfileDefaults(stored) : null;
}

export type ProfileUpdateResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; field: ProfileField | null; message: string };

/** Aendert einzelne Profilangaben; legt das Profil an, falls es fehlt. */
export async function updateProfile(
  db: EigenwaertsDatabase,
  patch: ProfilePatch,
  options: ServiceOptions = {},
): Promise<ProfileUpdateResult> {
  const { clock } = resolveContext(options);
  try {
    const tx = db.transaction('profile', 'readwrite');
    const now = clock();
    const current = (await tx.store.get(USER_PROFILE_ID)) ?? emptyProfile(now);
    const checked = applyProfilePatch(current, patch, now);
    if (!checked.ok) {
      await tx.done;
      return checked;
    }
    await tx.store.put(checked.profile);
    await tx.done;
    return { ok: true, profile: checked.profile };
  } catch {
    return { ok: false, field: null, message: STORAGE_MESSAGE };
  }
}

/** Einstellungen, immer vollstaendig (fehlender Datensatz → Standards, wird nicht geschrieben). */
export async function getSettings(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<AppSettings> {
  const { clock } = resolveContext(options);
  return withSettingsDefaults(await createRepositories(db).settings.get(), clock());
}

export type SettingsUpdateResult =
  | { ok: true; settings: AppSettings }
  | { ok: false; field: SettingsField | null; message: string };

/** Prueft und speichert Einstellungen (Tageszeiten, Paketvorgabe, Lieblingsfarbe …). */
export async function updateSettings(
  db: EigenwaertsDatabase,
  patch: SettingsPatch,
  options: ServiceOptions = {},
): Promise<SettingsUpdateResult> {
  const { clock } = resolveContext(options);
  try {
    const tx = db.transaction('settings', 'readwrite');
    const now = clock();
    const current = withSettingsDefaults(await tx.store.get(APP_SETTINGS_ID), now);
    const checked = applySettingsPatch(current, patch, now);
    if (!checked.ok) {
      await tx.done;
      return checked;
    }
    await tx.store.put(checked.settings);
    await tx.done;
    return { ok: true, settings: checked.settings };
  } catch {
    return { ok: false, field: null, message: STORAGE_MESSAGE };
  }
}

/** Merkt sich den Zeitpunkt der letzten Datensicherung (fuer Erinnerungstexte). */
export async function markBackupDone(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<AppSettings> {
  const { clock } = resolveContext(options);
  const tx = db.transaction('settings', 'readwrite');
  const now = clock();
  const next = { ...withSettingsDefaults(await tx.store.get(APP_SETTINGS_ID), now), lastBackupAt: now, updatedAt: now };
  await tx.store.put(next);
  await tx.done;
  return next;
}
