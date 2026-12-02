import { describe, expect, it } from 'vitest';
import { BACKUP_HINT_SHORT, BACKUP_TEXTS, DELETE_TEXTS, greeting } from '../../src/features/profile/logic';

describe('greeting', () => {
  it('mit Namen', () => {
    expect(greeting('Mia', 'woche')).toBe('Hallo, Mia! Das ist deine Woche.');
    expect(greeting('  Testkind ', 'heute')).toBe('Hallo, Testkind! Das ist dein Tag heute.');
  });

  it('ohne Namen freundlich und ohne Platzhalter', () => {
    for (const name of [null, undefined, '', '   ']) {
      const text = greeting(name, 'woche');
      expect(text).toBe('Hallo! Das ist deine Woche.');
      expect(text).not.toMatch(/undefined|null|\{|,\s*!/);
    }
    expect(greeting(null)).toBe('Hallo! Schön, dass du da bist.');
  });
});

describe('Hinweise zur Datensicherung', () => {
  it('erklären den möglichen Verlust und empfehlen regelmäßige Sicherung, ohne Angst zu machen', () => {
    expect(BACKUP_HINT_SHORT).toMatch(/Website-Daten/);
    expect(BACKUP_HINT_SHORT).toMatch(/Systemeinstellungen/);
    expect(BACKUP_TEXTS.recommendation).toMatch(/Sicherung/);
    const all = JSON.stringify({ BACKUP_TEXTS, DELETE_TEXTS });
    expect(all).not.toMatch(/Achtung|Warnung|Gefahr|unwiderruflich|!!/i);
  });
});
