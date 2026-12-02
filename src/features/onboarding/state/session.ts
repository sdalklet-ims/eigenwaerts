// Ablauf der Kennenlernreise ausserhalb von React (testbar mit fake-indexeddb).
// Eingaben laufen durch den fertigen onboardingReducer; jede Aenderung am Entwurf wird
// sofort (zusammengefasst, der Reihe nach) per saveDraft gespeichert. So setzt ein Neuladen
// oder Abbruch genau am selben Schritt fort. Abschluss ueber completeOnboarding.

import type { OnboardingDraft } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import type { ServiceOptions } from '../../homework/services/context';
import { initialOnboardingState, onboardingReducer, type OnboardingAction, type OnboardingState } from '../logic';
import { ONBOARDING_MESSAGES, completeOnboarding, saveDraft, startOnboarding } from '../services';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export interface SessionState {
  status: 'loading' | 'ready' | 'completing' | 'done' | 'error';
  onb: OnboardingState;
  /** Begruessung zeigen (nur bei einem ganz neuen Start, nicht beim Fortsetzen). */
  showWelcome: boolean;
  /** Ein frueherer Zwischenstand wurde wiederhergestellt. */
  resumed: boolean;
  saveState: SaveState;
  /** Freundliche Meldung, wenn Speichern oder Abschluss nicht geklappt hat. */
  message: string | null;
}

export class OnboardingSession {
  private state: SessionState = {
    status: 'loading',
    onb: initialOnboardingState(),
    showWelcome: false,
    resumed: false,
    saveState: 'idle',
    message: null,
  };
  private listeners = new Set<() => void>();
  private saving: Promise<void> | null = null;
  private dirty = false;
  private started: Promise<void> | null = null;

  constructor(
    private readonly db: EigenwaertsDatabase,
    private readonly options: ServiceOptions = {},
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): SessionState => this.state;

  private set(patch: Partial<SessionState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  get draft(): OnboardingDraft {
    return this.state.onb.draft;
  }

  /** Laedt den Entwurf (oder legt einen vorbelegten an). Mehrfacher Aufruf ist harmlos. */
  start(): Promise<void> {
    this.started ??= (async () => {
      try {
        const s = await startOnboarding(this.db);
        this.set({ status: 'ready', onb: initialOnboardingState(s.draft), showWelcome: !s.resumed, resumed: s.resumed });
      } catch {
        this.set({ status: 'error', message: ONBOARDING_MESSAGES.storage });
      }
    })();
    return this.started;
  }

  dispatch(action: OnboardingAction): void {
    if (this.state.status !== 'ready') return;
    const before = this.state.onb.draft;
    const onb = onboardingReducer(this.state.onb, action);
    this.set({ onb });
    if (onb.draft !== before) this.scheduleSave();
  }

  /** „Los geht’s“ auf der Begruessung: ab jetzt gibt es einen Zwischenstand. */
  begin(): void {
    if (this.state.status !== 'ready') return;
    this.set({ showWelcome: false });
    this.scheduleSave();
  }

  /** „Alles überspringen“ (auch ohne Namen, auch von der Begruessung aus). */
  skipAll(): void {
    this.set({ showWelcome: false });
    this.dispatch({ type: 'alles-ueberspringen' });
  }

  private scheduleSave(): void {
    this.dirty = true;
    if (!this.saving) this.saving = this.saveLoop();
  }

  private async saveLoop(): Promise<void> {
    let ok = true;
    while (this.dirty) {
      this.dirty = false;
      this.set({ saveState: 'saving' });
      const r = await saveDraft(this.db, this.state.onb.draft, this.options);
      ok = r.ok;
    }
    this.saving = null;
    this.set({ saveState: ok ? 'saved' : 'failed', message: ok ? null : ONBOARDING_MESSAGES.storage });
  }

  /** Wartet, bis alles gespeichert ist. */
  async flush(): Promise<void> {
    while (this.saving) await this.saving;
  }

  /** Abschluss: Profil, Einstellungen, Faecher (ohne Doppel-Faecher), Lernprofil. */
  async complete(): Promise<boolean> {
    if (this.state.status !== 'ready') return false;
    this.set({ status: 'completing', message: null });
    await this.flush();
    const r = await completeOnboarding(this.db, this.state.onb.draft, this.options);
    if (!r.ok) {
      this.set({ status: 'ready', message: r.message });
      return false;
    }
    this.set({ status: 'done' });
    return true;
  }
}
