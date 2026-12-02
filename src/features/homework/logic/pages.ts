// Seitenangaben: normalisieren, anzeigen und aus Text lesen. Rein, ohne Seiteneffekte.

/** Kleinste und groesste erlaubte Seitenzahl (wie im Wochenplan-Schema). */
export const MIN_PAGE = 1;
export const MAX_PAGE = 999;
/** Mehr Seiten gehoeren nicht zu einer Aufgabe (wie im Wochenplan-Schema). */
export const MAX_PAGES_PER_ASSIGNMENT = 200;

/** Aufsteigend sortiert, ohne Doppelte, nur ganze Zahlen. */
export function normalizePages(pages: readonly number[]): number[] {
  return [...new Set(pages.filter((p) => Number.isInteger(p)))].sort((a, b) => a - b);
}

/** Fasst aufeinanderfolgende Seitenzahlen zusammen: [1,2,5] → "1–2, 5". */
export function formatPageList(pages: readonly number[]): string {
  const sorted = normalizePages(pages);
  const parts: string[] = [];
  let start: number | null = null;
  let prev: number | null = null;
  const flush = () => {
    if (start === null || prev === null) return;
    parts.push(start === prev ? String(start) : `${start}–${prev}`);
  };
  for (const p of sorted) {
    if (prev !== null && p === prev + 1) {
      prev = p;
      continue;
    }
    flush();
    start = p;
    prev = p;
  }
  flush();
  return parts.join(', ');
}

/** Anzeige fuer Pakete/Kalender: "S. 24–25" bzw. "" ohne Seiten. */
export function formatPages(pages: readonly number[]): string {
  return pages.length === 0 ? '' : `S. ${formatPageList(pages)}`;
}

export type PageInputResult = { ok: true; pages: number[] } | { ok: false; message: string };

const RANGE = /^(\d+)\s*(?:-|–|—|bis)\s*(\d+)$/i;
const SINGLE = /^\d+$/;

/**
 * Liest Seiten aus einer Eingabe wie „24-27, 30“, „S. 12 bis 14; 20“ oder „5 7 9“.
 * Leere Eingabe = keine Seiten. Umgekehrte Bereiche („27-24“) werden aufsteigend gelesen.
 */
export function parsePageInput(input: string): PageInputResult {
  const cleaned = input
    .replace(/\b(?:seiten|seite|s\.)\s*/gi, ' ')
    .replace(/\s*(?:-|–|—)\s*/g, '-')
    .replace(/\s+bis\s+/gi, '-')
    .trim();
  if (cleaned === '') return { ok: true, pages: [] };

  const tokens = cleaned.split(/[,;+]|\s+|\bund\b/i).map((t) => t.trim()).filter((t) => t !== '' && t.toLowerCase() !== 'und');
  const pages: number[] = [];
  for (const token of tokens) {
    const range = RANGE.exec(token);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      const from = Math.min(a, b);
      const to = Math.max(a, b);
      if (from < MIN_PAGE || to > MAX_PAGE) return outOfRange();
      if (to - from + 1 > MAX_PAGES_PER_ASSIGNMENT) {
        return { ok: false, message: `Das sind sehr viele Seiten. Bitte höchstens ${MAX_PAGES_PER_ASSIGNMENT} Seiten eintragen.` };
      }
      for (let p = from; p <= to; p++) pages.push(p);
      continue;
    }
    if (SINGLE.test(token)) {
      const p = Number(token);
      if (p < MIN_PAGE || p > MAX_PAGE) return outOfRange();
      pages.push(p);
      continue;
    }
    return {
      ok: false,
      message: `„${token}“ kann ich nicht als Seite lesen. Schreib die Seiten zum Beispiel so: 24-27, 30`,
    };
  }
  const result = normalizePages(pages);
  if (result.length > MAX_PAGES_PER_ASSIGNMENT) {
    return { ok: false, message: `Das sind sehr viele Seiten. Bitte höchstens ${MAX_PAGES_PER_ASSIGNMENT} Seiten eintragen.` };
  }
  return { ok: true, pages: result };
}

function outOfRange(): PageInputResult {
  return { ok: false, message: `Seitenzahlen gehen von ${MIN_PAGE} bis ${MAX_PAGE}.` };
}
