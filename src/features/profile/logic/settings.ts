// Einstellungen: Standardwerte und Validierung (rein, wirft nie).

import {
  APP_SETTINGS_ID,
  PLANNING_STEP_MINUTES,
  SCHEMA_VERSIONS,
  type AppSettings,
  type IsoDateTime,
} from '../../../types';
import { DEFAULT_DAY_BOUNDS, GRID_STEP_MINUTES, minutesToTime, parseTimeOfDay } from '../../calendar/logic';
import { SUBJECT_COLORS, subjectColorVar, isSubjectColor } from '../../homework/logic/subjects';

/** Lieblingsfarben = dieselben Pastell-Tokens wie die Fachfarben. */
export const ACCENT_COLORS = SUBJECT_COLORS;
/** Entspricht `--accent: var(--color-sage)` in tokens.css. */
export const DEFAULT_ACCENT_COLOR = '--color-sage';

/** Gleiche Standards wie der Kalender (07:00–20:00, calendar/state/persistence). */
export const SETTINGS_DAY_START = minutesToTime(DEFAULT_DAY_BOUNDS.startMinutes);
export const SETTINGS_DAY_END = minutesToTime(DEFAULT_DAY_BOUNDS.endMinutes);

export const MIN_DAY_SPAN_MINUTES = 4 * 60;
export const MIN_PACKAGE_MINUTES = PLANNING_STEP_MINUTES;
export const MAX_PACKAGE_MINUTES = 120;
/**
 * Vorgabe der Standard-Paketlaenge (= Dauer einer neuen Lernzeit im Kalender). 30 Minuten wie
 * bisher im Kalender; vorher stand hier 15, das haette nach dem Onboarding still die Dauer
 * neuer Lernzeiten halbiert (Phase 4, Stufe 2).
 */
export const DEFAULT_PACKAGE_MINUTES = 30;

export function defaultSettings(now: IsoDateTime): AppSettings {
  return {
    id: APP_SETTINGS_ID,
    schemaVersion: SCHEMA_VERSIONS.appSettings,
    createdAt: now,
    updatedAt: now,
    dataBaseUrl: 'data/',
    dayStart: SETTINGS_DAY_START,
    dayEnd: SETTINGS_DAY_END,
    defaultPackageMinutes: DEFAULT_PACKAGE_MINUTES,
    reducedMotion: false,
    lastIndexCheckAt: null,
    lastBackupAt: null,
    accentColor: null,
    onboardingDraft: null,
  };
}

/** Gespeicherte Einstellungen mit Standards ergaenzt (aeltere Datensaetze ohne neue Felder). */
export function withSettingsDefaults(stored: AppSettings | undefined, now: IsoDateTime): AppSettings {
  const base = defaultSettings(now);
  if (!stored) return base;
  return { ...base, ...stored, accentColor: stored.accentColor ?? null, onboardingDraft: stored.onboardingDraft ?? null };
}

export function isAccentColor(value: unknown): value is string {
  return typeof value === 'string' && isSubjectColor(value);
}

/** CSS-Variable der Lieblingsfarbe (Standard Salbeigruen). */
export function accentColorVar(settings: Pick<AppSettings, 'accentColor'> | undefined): string {
  return settings?.accentColor && isAccentColor(settings.accentColor) ? subjectColorVar(settings.accentColor) : DEFAULT_ACCENT_COLOR;
}

/** Was die Oberflaeche aendern darf. */
export interface SettingsPatch {
  dayStart?: string;
  dayEnd?: string;
  defaultPackageMinutes?: number;
  accentColor?: string | null;
  reducedMotion?: boolean;
}

export type SettingsField = keyof SettingsPatch;

export type SettingsCheck =
  | { ok: true; settings: AppSettings }
  | { ok: false; field: SettingsField; message: string };

export const SETTINGS_MESSAGES = {
  time: 'Bitte gib eine Uhrzeit wie 07:00 ein.',
  grid: 'Bitte nimm eine Uhrzeit in Viertelstunden, zum Beispiel 07:15 oder 07:30.',
  order: 'Der Tag soll anfangen, bevor er aufhört. Schau noch mal auf die beiden Uhrzeiten.',
  span: 'Der Tag braucht mindestens 4 Stunden, damit alles Platz hat.',
  minutes: 'Bitte nimm 15, 30, 45 … Minuten (höchstens 120).',
  accent: 'Diese Farbe gibt es hier nicht.',
  reducedMotion: 'Bitte wähle an oder aus.',
} as const;

function checkTime(value: unknown): { ok: true; minutes: number } | { ok: false; message: string } {
  if (typeof value !== 'string') return { ok: false, message: SETTINGS_MESSAGES.time };
  const minutes = parseTimeOfDay(value.trim());
  if (minutes === null) return { ok: false, message: SETTINGS_MESSAGES.time };
  if (minutes % GRID_STEP_MINUTES !== 0) return { ok: false, message: SETTINGS_MESSAGES.grid };
  return { ok: true, minutes };
}

/**
 * Wendet eine Aenderung auf die aktuellen Einstellungen an und prueft das Ergebnis.
 * Nie eine Exception, immer eine freundliche Meldung mit dem betroffenen Feld.
 */
export function applySettingsPatch(current: AppSettings, patch: SettingsPatch, now: IsoDateTime): SettingsCheck {
  const p = (patch ?? {}) as Record<string, unknown>;
  const next: AppSettings = { ...current };

  for (const field of ['dayStart', 'dayEnd'] as const) {
    if (p[field] === undefined) continue;
    const t = checkTime(p[field]);
    if (!t.ok) return { ok: false, field, message: t.message };
    next[field] = String(p[field]).trim();
  }
  if (p.dayStart !== undefined || p.dayEnd !== undefined) {
    const start = parseTimeOfDay(next.dayStart);
    const end = parseTimeOfDay(next.dayEnd);
    const field: SettingsField = p.dayEnd !== undefined ? 'dayEnd' : 'dayStart';
    if (start === null || end === null) return { ok: false, field, message: SETTINGS_MESSAGES.time };
    if (start >= end) return { ok: false, field, message: SETTINGS_MESSAGES.order };
    if (end - start < MIN_DAY_SPAN_MINUTES) return { ok: false, field, message: SETTINGS_MESSAGES.span };
  }

  if (p.defaultPackageMinutes !== undefined) {
    const m = p.defaultPackageMinutes;
    if (
      typeof m !== 'number' ||
      !Number.isInteger(m) ||
      m < MIN_PACKAGE_MINUTES ||
      m > MAX_PACKAGE_MINUTES ||
      m % PLANNING_STEP_MINUTES !== 0
    ) {
      return { ok: false, field: 'defaultPackageMinutes', message: SETTINGS_MESSAGES.minutes };
    }
    next.defaultPackageMinutes = m;
  }

  if (p.accentColor !== undefined) {
    if (p.accentColor === null) next.accentColor = null;
    else if (isAccentColor(p.accentColor)) next.accentColor = subjectColorVar(p.accentColor);
    else return { ok: false, field: 'accentColor', message: SETTINGS_MESSAGES.accent };
  }

  if (p.reducedMotion !== undefined) {
    if (typeof p.reducedMotion !== 'boolean') return { ok: false, field: 'reducedMotion', message: SETTINGS_MESSAGES.reducedMotion };
    next.reducedMotion = p.reducedMotion;
  }

  next.updatedAt = now;
  return { ok: true, settings: next };
}
