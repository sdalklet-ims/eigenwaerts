// Zustand von Profil und Einstellungen ausserhalb von React (testbar mit fake-indexeddb).
// Ein Store pro Datenbank und Seite: Kopfzeilen (Begruessung, Avatar), Akzentfarbe, Tab „Ich“
// und die Kennenlernreise lesen denselben Stand. Aenderungen laufen ueber die fertigen Dienste
// (updateProfile/updateSettings), werden der Reihe nach gespeichert und sofort verteilt.

import type { AppSettings, UserProfile } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import type { ServiceOptions } from '../../homework/services/context';
import { withSettingsDefaults, type ProfilePatch, type SettingsPatch } from '../logic';
import {
  getProfile,
  getSettings,
  markBackupDone,
  updateProfile,
  updateSettings,
  type ProfileUpdateResult,
  type SettingsUpdateResult,
} from '../services';

export interface ProfileState {
  status: 'loading' | 'ready' | 'error';
  /** null = noch kein Profil gespeichert. */
  profile: UserProfile | null;
  /** Immer vollstaendig (Standards, solange nichts gespeichert ist). */
  settings: AppSettings;
  /** Kennenlernreise abgeschlossen (auch „Alles überspringen“ zaehlt). */
  onboardingCompleted: boolean;
}

export class ProfileStore {
  private state: ProfileState;
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private loaded: Promise<void> | null = null;

  constructor(
    private readonly db: EigenwaertsDatabase,
    private readonly options: ServiceOptions = {},
  ) {
    const now = (options.clock ?? (() => new Date().toISOString()))();
    this.state = { status: 'loading', profile: null, settings: withSettingsDefaults(undefined, now), onboardingCompleted: false };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): ProfileState => this.state;

  private set(patch: Partial<ProfileState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Einmalig laden (mehrfacher Aufruf ist harmlos). */
  init(): Promise<void> {
    this.loaded ??= this.reload();
    return this.loaded;
  }

  /** Neu lesen, z. B. nach dem Abschluss der Kennenlernreise. */
  reload(): Promise<void> {
    return this.enqueue(async () => {
      try {
        const [profile, settings] = await Promise.all([getProfile(this.db), getSettings(this.db, this.options)]);
        this.set({ status: 'ready', profile, settings, onboardingCompleted: Boolean(profile?.onboardingCompletedAt) });
      } catch {
        this.set({ status: 'error' });
      }
    });
  }

  updateProfile(patch: ProfilePatch): Promise<ProfileUpdateResult> {
    return this.enqueue(async () => {
      const r = await updateProfile(this.db, patch, this.options);
      if (r.ok) this.set({ profile: r.profile, onboardingCompleted: Boolean(r.profile.onboardingCompletedAt) });
      return r;
    });
  }

  updateSettings(patch: SettingsPatch): Promise<SettingsUpdateResult> {
    return this.enqueue(async () => {
      const r = await updateSettings(this.db, patch, this.options);
      if (r.ok) this.set({ settings: r.settings });
      return r;
    });
  }

  markBackupDone(): Promise<AppSettings> {
    return this.enqueue(async () => {
      const settings = await markBackupDone(this.db, this.options);
      this.set({ settings });
      return settings;
    });
  }
}

const shared = new WeakMap<EigenwaertsDatabase, ProfileStore>();

/** Ein Store pro Datenbank und Seite. */
export function sharedProfileStore(db: EigenwaertsDatabase): ProfileStore {
  let s = shared.get(db);
  if (!s) {
    s = new ProfileStore(db);
    shared.set(db, s);
  }
  return s;
}
