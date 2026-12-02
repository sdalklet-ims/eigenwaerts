// Drei Smileys fuer Selbsteinschaetzungen und ihre Abbildung auf die Rating-Skala (1–5).
//
// Abbildung (verbindlich, siehe docs/entscheidungen.md, Phase 4):
//   😕 = 1   😐 = 3   😊 = 5
// Die Werte 2 und 4 werden von den drei Smileys nicht vergeben; sie bleiben fuer eine
// spaetere feinere Skala frei und werden beim Lesen auf den naechstliegenden Smiley
// abgebildet (2 → 😕, 4 → 😊). Ein Rating ist nie eine Note und nie eine Bewertung.

import type { Rating } from '../../../types';

export type SmileyId = 'nicht-so' | 'okay' | 'sehr';

export interface Smiley {
  id: SmileyId;
  emoji: string;
  value: Rating;
}

export const SMILEYS: readonly Smiley[] = [
  { id: 'nicht-so', emoji: '😕', value: 1 },
  { id: 'okay', emoji: '😐', value: 3 },
  { id: 'sehr', emoji: '😊', value: 5 },
];

export function isRating(value: unknown): value is Rating {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

export function smileyToRating(id: SmileyId): Rating {
  return SMILEYS.find((s) => s.id === id)?.value ?? 3;
}

/** Smiley zu einem gespeicherten Rating (2 → 😕, 4 → 😊); null bei ungueltigem Wert. */
export function ratingToSmiley(value: unknown): Smiley | null {
  if (!isRating(value)) return null;
  const id: SmileyId = value <= 2 ? 'nicht-so' : value === 3 ? 'okay' : 'sehr';
  return SMILEYS.find((s) => s.id === id) ?? null;
}

/** Antworttexte fuer Fach-Einschaetzungen (Schritt 3). */
export const SUBJECT_RATING_LABELS: Readonly<Record<SmileyId, string>> = {
  'nicht-so': 'Mag ich nicht so gerne',
  okay: 'Finde ich ganz okay',
  sehr: 'Mag ich sehr gerne',
};

export interface RatingOption {
  smiley: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

/** Die drei Antworten fuer ein Fach. */
export function subjectRatingOptions(): RatingOption[] {
  return SMILEYS.map((s) => ({ smiley: s.id, emoji: s.emoji, value: s.value, label: SUBJECT_RATING_LABELS[s.id] }));
}
