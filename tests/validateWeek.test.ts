import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import indexFixture from './fixtures/index.json';
import { clone, plans } from './helpers';
import { validateIndex, validateIndexText, validateWeek, validateWeekText } from '../src/utils/validateWeek';
import { isoWeekIdOf, mondayOfWeek } from '../src/utils/dates';

function messages(input: unknown): string[] {
  const r = validateWeek(input);
  expect(r.ok).toBe(false);
  return r.errors.map((e) => `${e.path} | ${e.message}`);
}

describe('validateWeek – gültige Pläne', () => {
  it('akzeptiert das Beispiel KW49 ohne Hinweise', () => {
    const r = validateWeek(plans.kw49r1());
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.weekId).toBe('2026-KW49');
  });

  it('akzeptiert Revision 2, KW50 mit Mitteilungen und Übungsnummern', () => {
    expect(validateWeek(plans.kw49r2()).ok).toBe(true);
    expect(validateWeek(plans.kw50r1()).ok).toBe(true);
  });

  it('akzeptiert unbekannte Uhrzeit als null und eine gesetzte Uhrzeit', () => {
    const p = plans.kw49r1();
    expect(p.exams[0]?.time).toBeNull();
    p.exams[0]!.time = '08:15';
    expect(validateWeek(p).ok).toBe(true);
  });

  it('erlaubt $schema und updatedAt als Metadaten', () => {
    const p = { $schema: '../../../schemas/week.schema.json', updatedAt: '2026-11-30T15:00:00Z', ...plans.kw49r1() };
    expect(validateWeek(p).ok).toBe(true);
  });

  const publicWeek = resolve(__dirname, '../public/data/weeks/2026-KW49.json');
  const publicIndex = resolve(__dirname, '../public/data/index.json');
  it.runIf(existsSync(publicWeek))('veröffentlichter Plan public/data/weeks/2026-KW49.json ist gültig', () => {
    const r = validateWeekText(readFileSync(publicWeek, 'utf8'));
    expect(r.errors).toEqual([]);
  });
  it.runIf(existsSync(publicIndex))('veröffentlichter Index public/data/index.json ist gültig', () => {
    const r = validateIndexText(readFileSync(publicIndex, 'utf8'));
    expect(r.errors).toEqual([]);
  });
});

describe('validateWeek – ungültige Pläne mit deutschen Meldungen', () => {
  it('meldet fehlende Pflichtangabe mit Pfad und Aufgaben-ID', () => {
    const p = plans.kw49r1() as unknown as { tasks: Record<string, unknown>[] };
    delete p.tasks[0]!.dueDate;
    expect(messages(p)).toEqual([
      'tasks[0] | Aufgabe 1 (2026-KW49-MA-01): Pflichtangabe „Abgabedatum“ (dueDate) fehlt.',
    ]);
  });

  it('meldet unbekannte Felder', () => {
    const p = { ...plans.kw49r1(), lehrer: 'X' };
    expect(messages(p)).toEqual([' | Datei: Unbekanntes Feld „lehrer“ ist nicht erlaubt.']);
  });

  it('meldet falsche weekId, unmögliches Datum und falsche Uhrzeit verständlich', () => {
    const p = plans.kw49r1() as unknown as Record<string, unknown> & { exams: Record<string, unknown>[] };
    p.weekId = '2026-49';
    p.startDate = '2026-02-30';
    p.exams[0]!.time = '8 Uhr';
    const m = messages(p);
    expect(m).toContain('weekId | Woche: muss wie „2026-KW49“ aussehen (Jahr-KW-Wochennummer).');
    expect(m).toContain('startDate | Startdatum: ist kein gültiges Kalenderdatum (JJJJ-MM-TT).');
    expect(m).toContain(
      'exams[0].time | Klassenarbeit 1 (EX-2026-12-11-MA) › Uhrzeit: muss eine Uhrzeit (HH:MM) oder null sein (unbekannt).',
    );
    expect(m).toHaveLength(3);
  });

  it('meldet falsche Typen, doppelte Seiten und ungültige Revision', () => {
    const p = plans.kw49r1() as unknown as Record<string, unknown> & { tasks: Record<string, unknown>[] };
    p.revision = 0;
    p.tasks[0]!.pages = [24, 24];
    p.tasks[1]!.required = 'ja';
    const m = messages(p);
    expect(m).toContain('revision | Revision: muss mindestens 1 sein.');
    expect(m).toContain('tasks[0].pages | Aufgabe 1 (2026-KW49-MA-01) › Seiten: enthält doppelte Einträge (Eintrag 1 und 2).');
    expect(m).toContain('tasks[1].required | Aufgabe 2 (2026-KW49-DE-01) › Pflicht: Falscher Typ: erwartet true/false.');
  });

  it('meldet falsch aufgebaute Aufgaben- und Prüfungs-IDs', () => {
    const p = plans.kw49r1();
    p.tasks[0]!.id = 'aufgabe1';
    p.exams[0]!.id = 'mathe';
    const m = messages(p);
    expect(m.some((x) => x.startsWith('tasks[0].id |') && x.includes('2026-KW49-MA-01'))).toBe(true);
    expect(m.some((x) => x.startsWith('exams[0].id |') && x.includes('EX-2026-12-11-MA'))).toBe(true);
  });

  it('prüft inhaltlich: Woche passt nicht zum Datum, Ende vor Start, doppelte IDs', () => {
    const p = plans.kw49r1();
    p.startDate = '2026-12-07';
    p.endDate = '2026-12-06';
    p.tasks[1]!.id = p.tasks[0]!.id;
    const m = messages(p);
    expect(m).toContain('endDate | Enddatum: liegt vor dem Startdatum 2026-12-07.');
    expect(m).toContain('startDate | Startdatum: 2026-12-07 liegt in 2026-KW50, nicht in 2026-KW49.');
    expect(m).toContain('tasks[1].id | Aufgabe 2 (2026-KW49-MA-01) › ID: ID „2026-KW49-MA-01“ kommt mehrfach vor.');
  });

  it('gibt Hinweise statt Fehler für ungewöhnliche, aber mögliche Angaben', () => {
    const p = plans.kw49r1();
    p.tasks[0]!.dueDate = '2026-11-20';
    const r = validateWeek(p);
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.path)).toEqual(['tasks[0].dueDate']);
  });

  it('wirft nie – auch nicht bei völlig falschen Eingaben', () => {
    for (const input of [null, undefined, 42, 'text', [], {}]) {
      expect(() => validateWeek(input)).not.toThrow();
      expect(validateWeek(input).ok).toBe(false);
    }
    const r = validateWeekText('{ kaputt');
    expect(r.ok).toBe(false);
    expect(r.errors[0]?.message).toMatch(/^Datei: Der Inhalt ist kein gültiges JSON/);
  });
});

describe('validateIndex', () => {
  it('akzeptiert einen gültigen Index', () => {
    expect(validateIndex(clone(indexFixture)).ok).toBe(true);
  });

  it('meldet doppelte Wochen und unpassende Dateinamen', () => {
    const idx = clone(indexFixture);
    idx.weeks[1]!.weekId = '2026-KW49';
    const r = validateIndex(idx);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.path)).toEqual(['weeks[1].weekId', 'weeks[1].file']);
    expect(r.errors[0]?.message).toBe('Wocheneintrag 2 › Woche: Woche „2026-KW49“ ist mehrfach eingetragen.');
  });

  it('meldet Schemafehler im Index', () => {
    const r = validateIndex({ schemaVersion: 1, weeks: [{ weekId: '2026-KW49', file: '../geheim.json', revision: 1 }] });
    expect(r.ok).toBe(false);
    const m = r.errors.map((e) => e.message);
    expect(m).toContain('Wocheneintrag 1 › Datei: muss wie „weeks/2026-KW49.json“ aussehen.');
    expect(m).toContain('Wocheneintrag 1: Pflichtangabe „Aktualisiert am“ (updatedAt) fehlt.');
  });
});

describe('Kalenderwochen', () => {
  it('berechnet ISO-Wochen auch über den Jahreswechsel', () => {
    expect(isoWeekIdOf('2026-11-30')).toBe('2026-KW49');
    expect(isoWeekIdOf('2026-12-04')).toBe('2026-KW49');
    expect(isoWeekIdOf('2025-12-29')).toBe('2026-KW01');
    expect(isoWeekIdOf('2027-01-01')).toBe('2026-KW53');
    expect(mondayOfWeek('2026-KW49')).toBe('2026-11-30');
    expect(mondayOfWeek('2025-KW53')).toBeNull();
  });
});
