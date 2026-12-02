// Test-Hilfen fuer Phase 4 (nur Fantasiedaten).
import type { ServiceOptions } from '../../src/features/homework/services/context';

export const NOW = '2026-12-02T10:00:00.000Z';
export const TODAY = '2026-12-02';

export function counterIds() {
  let n = 0;
  return (prefix: string) => `${prefix}:t${++n}`;
}

export function opts(overrides: Partial<ServiceOptions> = {}): Required<ServiceOptions> {
  return { clock: () => NOW, makeId: counterIds(), today: () => TODAY, ...overrides } as Required<ServiceOptions>;
}

/** Gueltige, kleine PNG-Data-URL (1×1 Pixel). */
export const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** Data-URL vorgegebener Gesamtlaenge. */
export function pngOfLength(length: number): string {
  const prefix = 'data:image/png;base64,';
  return prefix + 'A'.repeat(Math.max(0, length - prefix.length));
}
