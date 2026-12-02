// Profil des Kindes: Standardwerte, Normalisierung und Validierung (rein, wirft nie).
// Nur der Vorname wird erfragt; alles andere ist freiwillig. Auch ohne Vorname laeuft alles.

import { SCHEMA_VERSIONS, USER_PROFILE_ID, type IsoDateTime, type UserProfile } from '../../../types';
import { isAvatarId, validateAvatarImage } from './avatar';

export const MAX_NAME_LENGTH = 30;
export const MIN_AGE = 4;
export const MAX_AGE = 16;
export const MIN_GRADE = 1;
export const MAX_GRADE = 13;
export const MAX_INTEREST_LENGTH = 40;
export const MAX_INTERESTS = 30;

export const PROFILE_MESSAGES = {
  name: `Der Name darf höchstens ${MAX_NAME_LENGTH} Zeichen lang sein.`,
  age: `Das Alter kann eine Zahl von ${MIN_AGE} bis ${MAX_AGE} sein. Du kannst es auch leer lassen.`,
  grade: `Die Klasse kann eine Zahl von ${MIN_GRADE} bis ${MAX_GRADE} sein. Du kannst sie auch leer lassen.`,
  interest: `Ein Interesse darf höchstens ${MAX_INTEREST_LENGTH} Zeichen lang sein.`,
  interests: `Du kannst bis zu ${MAX_INTERESTS} Interessen sammeln.`,
  avatar: 'Dieses Bild gibt es hier nicht.',
} as const;

export function emptyProfile(now: IsoDateTime): UserProfile {
  return {
    id: USER_PROFILE_ID,
    schemaVersion: SCHEMA_VERSIONS.userProfile,
    createdAt: now,
    updatedAt: now,
    firstName: '',
    grade: null,
    avatar: null,
    interests: [],
    onboardingCompletedAt: null,
    age: null,
    avatarImage: null,
  };
}

/** Aeltere Profile ohne die Phase-4-Felder werden ergaenzt (nichts geht verloren). */
export function withProfileDefaults(stored: UserProfile): UserProfile {
  return { ...stored, age: stored.age ?? null, avatarImage: stored.avatarImage ?? null };
}

/** Leerraum zusammenfassen und kuerzen. */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function nameOrNull(firstName: string | null | undefined): string | null {
  const n = typeof firstName === 'string' ? cleanText(firstName) : '';
  return n === '' ? null : n;
}

type Check<T> = { ok: true; value: T } | { ok: false; message: string };

export function checkFirstName(value: unknown): Check<string> {
  if (value === null || value === undefined) return { ok: true, value: '' };
  if (typeof value !== 'string') return { ok: false, message: PROFILE_MESSAGES.name };
  const name = cleanText(value);
  return name.length > MAX_NAME_LENGTH ? { ok: false, message: PROFILE_MESSAGES.name } : { ok: true, value: name };
}

/** Zahl aus Eingabe ("8", 8, "", null). Leer = null. */
function checkWholeNumber(value: unknown, min: number, max: number, message: string): Check<number | null> {
  if (value === null || value === undefined) return { ok: true, value: null };
  if (typeof value === 'string' && value.trim() === '') return { ok: true, value: null };
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) return { ok: false, message };
  return { ok: true, value: n };
}

export const checkAge = (value: unknown) => checkWholeNumber(value, MIN_AGE, MAX_AGE, PROFILE_MESSAGES.age);
export const checkGrade = (value: unknown) => checkWholeNumber(value, MIN_GRADE, MAX_GRADE, PROFILE_MESSAGES.grade);

/** Interessen: Leerraum bereinigt, leere entfernt, Doppelte (Gross-/Kleinschreibung egal) nur einmal. */
export function checkInterests(value: unknown): Check<string[]> {
  if (!Array.isArray(value)) return { ok: false, message: PROFILE_MESSAGES.interest };
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return { ok: false, message: PROFILE_MESSAGES.interest };
    const text = cleanText(raw);
    if (text === '') continue;
    if (text.length > MAX_INTEREST_LENGTH) return { ok: false, message: PROFILE_MESSAGES.interest };
    const key = text.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.length > MAX_INTERESTS ? { ok: false, message: PROFILE_MESSAGES.interests } : { ok: true, value: out };
}

export interface ProfilePatch {
  firstName?: string | null;
  age?: number | string | null;
  grade?: number | string | null;
  interests?: string[];
  avatar?: string | null;
  avatarImage?: string | null;
}

export type ProfileField = keyof ProfilePatch;

export type ProfileCheck = { ok: true; profile: UserProfile } | { ok: false; field: ProfileField; message: string };

/** Wendet eine Aenderung an und prueft sie. Wirft nie. */
export function applyProfilePatch(current: UserProfile, patch: ProfilePatch, now: IsoDateTime): ProfileCheck {
  const p = (patch ?? {}) as Record<string, unknown>;
  const next: UserProfile = withProfileDefaults(current);
  if ('firstName' in p) {
    const c = checkFirstName(p.firstName);
    if (!c.ok) return { ok: false, field: 'firstName', message: c.message };
    next.firstName = c.value;
  }
  if ('age' in p) {
    const c = checkAge(p.age);
    if (!c.ok) return { ok: false, field: 'age', message: c.message };
    next.age = c.value;
  }
  if ('grade' in p) {
    const c = checkGrade(p.grade);
    if (!c.ok) return { ok: false, field: 'grade', message: c.message };
    next.grade = c.value;
  }
  if ('interests' in p) {
    const c = checkInterests(p.interests);
    if (!c.ok) return { ok: false, field: 'interests', message: c.message };
    next.interests = c.value;
  }
  if ('avatar' in p) {
    if (p.avatar !== null && !isAvatarId(p.avatar)) return { ok: false, field: 'avatar', message: PROFILE_MESSAGES.avatar };
    next.avatar = (p.avatar as string | null) ?? null;
  }
  if ('avatarImage' in p) {
    if (p.avatarImage === null || p.avatarImage === undefined) next.avatarImage = null;
    else {
      const c = validateAvatarImage(p.avatarImage);
      if (!c.ok) return { ok: false, field: 'avatarImage', message: c.message };
      next.avatarImage = c.value;
    }
  }
  next.updatedAt = now;
  return { ok: true, profile: next };
}
