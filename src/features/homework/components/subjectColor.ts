import type { CSSProperties } from 'react';

const FALLBACK_VAR = '--color-sky';
const VAR_NAME = /^--[a-z][a-z0-9-]*$/i;

/** Setzt --subject-color auf eine Variable aus tokens.css. Ungültige Namen fallen auf Himmelblau zurück. */
export function subjectStyle(colorVar: string | undefined): CSSProperties {
  const name = colorVar && VAR_NAME.test(colorVar) ? colorVar : FALLBACK_VAR;
  return { '--subject-color': `var(${name})` } as CSSProperties;
}
