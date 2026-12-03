import type { SmileyValue } from './types';

/** Die drei Smileys mit Beschriftung. Nie nur Farbe, immer Symbol und Text. */
export const SMILEY_OPTIONS: ReadonlyArray<{ value: SmileyValue; symbol: string; label: string }> = [
  { value: 'eher-nicht', symbol: '😕', label: 'Eher nicht' },
  { value: 'geht-so', symbol: '😐', label: 'Geht so' },
  { value: 'ja', symbol: '😊', label: 'Ja' },
];

export function smileyOption(value: SmileyValue) {
  const found = SMILEY_OPTIONS.find((option) => option.value === value);
  // SMILEY_OPTIONS enthält alle Werte; der Fallback ist nur für die Typprüfung.
  return found ?? SMILEY_OPTIONS[1]!;
}
