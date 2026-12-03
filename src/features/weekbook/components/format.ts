import type { CSSProperties } from 'react';

const FALLBACK_VAR = '--color-sky';
const VAR_NAME = /^--[a-z][a-z0-9-]*$/i;

/** Setzt --wbk-color auf eine Variable aus tokens.css. Ungültige Namen fallen auf Himmelblau zurück. */
export function colorStyle(colorVar: string | undefined): CSSProperties {
  const name = colorVar && VAR_NAME.test(colorVar) ? colorVar : FALLBACK_VAR;
  return { '--wbk-color': `var(${name})` } as CSSProperties;
}

/** Minuten als Text: „45 Min“, „2 Std“, „1 Std 15 Min“. */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} Min`;
  return rest === 0 ? `${hours} Std` : `${hours} Std ${rest} Min`;
}

/** Zahl als Anteil der Höhe in Prozent, für Balken (nur Layout, keine Anzeige). */
export function barPercent(count: number, max: number): string {
  if (max <= 0 || count <= 0) return '0%';
  return `${Math.round((count / max) * 100)}%`;
}
