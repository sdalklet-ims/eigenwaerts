// Avatare (mitgelieferte Illustrationen) und eigenes Profilbild (optional, nur lokal).

import { AVATAR_IMAGE_MAX_LENGTH, AVATAR_IMAGE_TYPES } from '../../../types';

export type AvatarId = 'fuchs' | 'katze' | 'eule' | 'baer' | 'hase' | 'pinguin' | 'igel' | 'delfin';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  /** Ersatzdarstellung, solange keine Illustration geladen ist. */
  emoji: string;
  /** Erwarteter Pfad der Illustration relativ zur App-Basis (Datei folgt mit der UI). */
  file: string;
}

const avatar = (id: AvatarId, label: string, emoji: string): AvatarOption => ({
  id,
  label,
  emoji,
  file: `illustrations/avatar-${id}.svg`,
});

export const AVATARS: readonly AvatarOption[] = [
  avatar('fuchs', 'Fuchs', '🦊'),
  avatar('katze', 'Katze', '🐱'),
  avatar('eule', 'Eule', '🦉'),
  avatar('baer', 'Bär', '🐻'),
  avatar('hase', 'Hase', '🐰'),
  avatar('pinguin', 'Pinguin', '🐧'),
  avatar('igel', 'Igel', '🦔'),
  avatar('delfin', 'Delfin', '🐬'),
];

export const AVATAR_IDS: readonly AvatarId[] = AVATARS.map((a) => a.id);

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && (AVATAR_IDS as readonly string[]).includes(value);
}

export function findAvatar(id: string | null | undefined): AvatarOption | null {
  return AVATARS.find((a) => a.id === id) ?? null;
}

export const AVATAR_IMAGE_MESSAGES = {
  type: 'Dieses Bild kann ich nicht nehmen. Bitte wähle ein Foto (JPG, PNG oder WebP).',
  size: 'Dieses Bild ist zu groß. Bitte nimm ein kleineres Bild.',
} as const;

export type AvatarImageCheck = { ok: true; value: string } | { ok: false; message: string };

const DATA_URL_RE = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Prueft eine Profilbild-Data-URL (Format und Groesse). Wirft nie. */
export function validateAvatarImage(value: unknown): AvatarImageCheck {
  if (typeof value !== 'string') return { ok: false, message: AVATAR_IMAGE_MESSAGES.type };
  const m = DATA_URL_RE.exec(value);
  if (!m || !(AVATAR_IMAGE_TYPES as readonly string[]).includes(m[1] ?? '')) {
    return { ok: false, message: AVATAR_IMAGE_MESSAGES.type };
  }
  if (value.length > AVATAR_IMAGE_MAX_LENGTH) return { ok: false, message: AVATAR_IMAGE_MESSAGES.size };
  return { ok: true, value };
}

export interface ScaledSize {
  width: number;
  height: number;
}

/**
 * Zielgroesse fuer das Verkleinern per Canvas (die UI zeichnet): Seitenverhaeltnis bleibt,
 * die laengere Seite wird hoechstens `max` Pixel, es wird nie vergroessert.
 * Ungueltige Angaben → null.
 */
export function computeScaledSize(width: number, height: number, max = 256): ScaledSize | null {
  if (![width, height, max].every((n) => Number.isFinite(n) && n > 0)) return null;
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
