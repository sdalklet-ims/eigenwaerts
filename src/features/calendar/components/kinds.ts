// Symbole je Terminart. Farben kommen per CSS (calendar.css), Symbol + Titel tragen die Bedeutung.

import type { GridBlockKind } from './types';

export const KIND_SYMBOL: Readonly<Record<GridBlockKind, string>> = {
  schule: '🏫',
  sport: '⚽',
  tanzen: '💃',
  hort: '🧸',
  aufgabe: '✏️',
  lernen: '📖',
  spielen: '🎲',
  freizeit: '🌳',
  sonstiges: '✨',
};

/** „Hobby“ = 'sonstiges' mit Kollisionsklasse 'exklusiv' (fester Termin, z. B. Musikschule). */
export const HOBBY_SYMBOL = '🎨';

export function symbolFor(kind: GridBlockKind, collisionClass?: string): string {
  if (kind === 'sonstiges' && collisionClass === 'exklusiv') return HOBBY_SYMBOL;
  return KIND_SYMBOL[kind];
}
