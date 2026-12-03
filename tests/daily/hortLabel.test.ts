import { describe, expect, it } from 'vitest';
import { isSameLabel } from '../../src/features/daily/components/DayTimeline';

describe('Hort-Karte (Phase 8): „Hort“ nicht doppelt', () => {
  it('erkennt denselben Namen unabhängig von Groß-/Kleinschreibung und Rand-Leerzeichen', () => {
    expect(isSameLabel('Hort', 'Hort')).toBe(true);
    expect(isSameLabel(' hort ', 'Hort')).toBe(true);
    expect(isSameLabel('Hort Sonnenschein', 'Hort')).toBe(false);
    expect(isSameLabel('Nachmittag', 'Hort')).toBe(false);
    expect(isSameLabel(null, 'Hort')).toBe(false);
  });
});
