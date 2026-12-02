// Lieblingsfarbe → CSS-Variable `--accent` am Wurzelelement (live, ohne Neuladen).
// Nur die sechs Pastell-Tokens sind erlaubt; Tusche-Text bleibt auf allen gut lesbar
// (Kontrast geprueft in tests/profile/accent.test.ts).

import { accentColorVar } from '../logic';

/** Setzt `--accent` auf die Lieblingsfarbe (null/ungueltig → Standard Salbeigruen). */
export function applyAccentColor(token: string | null | undefined, root: HTMLElement | null = globalThis.document?.documentElement ?? null): string {
  const cssVar = accentColorVar({ accentColor: token ?? null });
  root?.style.setProperty('--accent', `var(${cssVar})`);
  root?.setAttribute('data-accent', cssVar.replace(/^--color-/, ''));
  return cssVar;
}

/** Hex-Werte der Pastell-Tokens (wie tokens.css) fuer die Kontrastpruefung. */
export const PASTEL_HEX: Readonly<Record<string, string>> = {
  '--color-sage': '#D5E2CA',
  '--color-sky': '#CFDFEE',
  '--color-butter': '#F2E3B6',
  '--color-blossom': '#EAD1D7',
  '--color-lilac': '#DED5EB',
  '--color-apricot': '#EED5C0',
};
export const INK_HEX = '#343D38';

function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG-Kontrastverhaeltnis zweier Farben. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
