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
