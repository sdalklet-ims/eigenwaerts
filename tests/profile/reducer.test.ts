import { describe, expect, it } from 'vitest';
import {
  INTRO_FIELDS,
  createInitialDraft,
  initialOnboardingState,
  normalizeDraft,
  onboardingReducer,
  stepProgress,
  type OnboardingAction,
  type OnboardingState,
} from '../../src/features/onboarding/logic';
import { NOW } from './helpers';
import { SCHEMA_VERSIONS, type Subject } from '../../src/types';

function run(actions: OnboardingAction[], start: OnboardingState = initialOnboardingState()): OnboardingState {
  return actions.reduce(onboardingReducer, start);
}

describe('Onboarding-Ablauf (Reducer)', () => {
  it('geht vor und zurück und endet in „bereit zum Abschluss“', () => {
    let s = run([{ type: 'vorname', value: 'Testkind' }, { type: 'weiter' }]);
    expect(s.draft.stepId).toBe('interessen');
    expect(stepProgress(s.draft)).toEqual({ current: 2, total: 5 });
    s = run([{ type: 'zurueck' }], s);
    expect(s.draft.stepId).toBe('kennenlernen');
    expect(s.draft.firstName).toBe('Testkind'); // nichts geht verloren
    s = run([{ type: 'zurueck' }], s);
    expect(s.draft.stepId).toBe('kennenlernen');
    s = run([{ type: 'weiter' }, { type: 'weiter' }, { type: 'weiter' }, { type: 'weiter' }], s);
    expect(s.draft.stepId).toBe('gestaltung');
    expect(s.draft.readyToComplete).toBe(false);
    s = run([{ type: 'weiter' }], s);
    expect(s.draft.readyToComplete).toBe(true);
    s = run([{ type: 'zurueck' }], s);
    expect(s.draft).toMatchObject({ readyToComplete: false, stepId: 'gestaltung' });
  });

  it('„Weiter“ ohne Vornamen gibt nur einen freundlichen Hinweis, „Später“ geht trotzdem', () => {
    let s = run([{ type: 'weiter' }]);
    expect(s.draft.stepId).toBe('kennenlernen');
    expect(s.notice).toBe(INTRO_FIELDS.firstName.missing);
    s = run([{ type: 'ueberspringen' }], s);
    expect(s.draft.stepId).toBe('interessen');
    expect(s.notice).toBeNull();
    expect(s.draft.skippedSteps).toEqual(['kennenlernen']);
  });

  it('alles überspringen ist jederzeit möglich', () => {
    const s = run([{ type: 'alles-ueberspringen' }]);
    expect(s.draft.readyToComplete).toBe(true);
    expect(s.draft.skippedSteps).toEqual(['kennenlernen', 'interessen', 'faecher', 'lernen', 'gestaltung']);
  });

  it('Eingaben: ungültige Werte ändern nichts und setzen eine Meldung (keine Exception)', () => {
    let s = run([{ type: 'alter', value: '8' }, { type: 'klasse', value: 3 }]);
    expect(s.draft).toMatchObject({ age: 8, grade: 3 });
    s = run([{ type: 'alter', value: 'acht' }], s);
    expect(s.draft.age).toBe(8);
    expect(s.notice).toMatch(/Alter/);
    s = run([{ type: 'klasse', value: 99 }], s);
    expect(s.draft.grade).toBe(3);
    expect(s.notice).toMatch(/Klasse/);
    s = run([{ type: 'alter', value: '' }], s);
    expect(s.draft.age).toBeNull();
    s = run([{ type: 'vorname', value: 'x'.repeat(40) }], s);
    expect(s.notice).toMatch(/höchstens/);
    s = run([{ type: 'lieblingsfarbe', color: 'rot' }, { type: 'avatar', avatar: 'drache' }], s);
    expect(s.draft.accentColor).toBeNull();
    expect(s.draft.avatar).toBeNull();
    s = run([{ type: 'lieblingsfarbe', color: 'flieder' }, { type: 'avatar', avatar: 'igel' }], s);
    expect(s.draft).toMatchObject({ accentColor: '--color-lilac', avatar: 'igel' });
  });

  it('Interessen: umschalten, eigene ergänzen, keine Doppelten', () => {
    const s = run([
      { type: 'interesse-umschalten', label: 'Malen' },
      { type: 'interesse-umschalten', label: 'Tiere' },
      { type: 'interesse-umschalten', label: 'Malen' },
      { type: 'interesse-hinzufuegen', label: '  Schwimmen  ' },
      { type: 'interesse-hinzufuegen', label: 'schwimmen' },
      { type: 'interesse-hinzufuegen', label: '   ' },
    ]);
    expect(s.draft.interests).toEqual(['Tiere', 'Schwimmen']);
  });

  it('Fächer: Vorschläge, eigene, „Mathematik“ wird zu Mathe (keine Dopplung), Smileys, Farben', () => {
    let s = run([
      { type: 'fach-umschalten', key: 'mathe' },
      { type: 'fach-umschalten', key: 'deutsch' },
      { type: 'fach-hinzufuegen', name: 'Mathematik' },
    ]);
    expect(s.draft.subjects.map((c) => c.key)).toEqual(['mathe', 'deutsch']);
    expect(s.notice).toMatch(/schon dabei/);
    s = run(
      [
        { type: 'fach-hinzufuegen', name: 'Schach' },
        { type: 'fach-bewerten', key: 'mathe', value: 5 },
        { type: 'fach-bewerten', key: 'eigen:schach', value: 1 },
        { type: 'fach-farbe', key: 'deutsch', color: '--color-butter' },
        { type: 'fach-farbe', key: 'deutsch', color: 'pink' },
      ],
      s,
    );
    expect(s.notice).toMatch(/Farbe/);
    expect(s.draft.subjects.map((c) => [c.key, c.rating, c.color])).toEqual([
      ['mathe', 5, null],
      ['deutsch', null, '--color-butter'],
      ['eigen:schach', 1, null],
    ]);
    s = run([{ type: 'fach-umschalten', key: 'mathe' }, { type: 'fach-bewerten', key: 'mathe', value: 3 }], s);
    expect(s.draft.subjects.map((c) => c.key)).toEqual(['deutsch', 'eigen:schach']);
    expect(s.notice).toMatch(/nicht ausgewählt/);
  });

  it('Lernfragen: einzeln beantworten, ändern, wieder offen lassen', () => {
    let s = run([
      { type: 'lernfrage', dimension: 'einteilen', value: 3 },
      { type: 'lernfrage', dimension: 'hausaufgaben-gern', value: 1 },
      { type: 'lernfrage', dimension: 'einteilen', value: 5 },
    ]);
    expect(s.draft.learning).toEqual([
      { dimension: 'hausaufgaben-gern', value: 1 },
      { dimension: 'einteilen', value: 5 },
    ]);
    s = run([{ type: 'lernfrage', dimension: 'hausaufgaben-gern', value: null }], s);
    expect(s.draft.learning).toEqual([{ dimension: 'einteilen', value: 5 }]);
    s = run([{ type: 'lernfrage', dimension: 'einteilen', value: 7 as never }], s);
    expect(s.draft.learning).toEqual([{ dimension: 'einteilen', value: 5 }]);
    expect(s.notice).toMatch(/Smiley/);
  });

  it('Antworten verändern den Ablauf nicht (keine Anpassung an die Antworten)', () => {
    const low = run([{ type: 'ueberspringen' }, { type: 'ueberspringen' }, { type: 'ueberspringen' }, { type: 'lernfrage', dimension: 'dranbleiben', value: 1 }, { type: 'weiter' }]);
    const high = run([{ type: 'ueberspringen' }, { type: 'ueberspringen' }, { type: 'ueberspringen' }, { type: 'lernfrage', dimension: 'dranbleiben', value: 5 }, { type: 'weiter' }]);
    expect(low.draft.stepId).toBe(high.draft.stepId);
    expect({ ...low.draft, learning: [] }).toEqual({ ...high.draft, learning: [] });
  });
});

describe('Entwurf', () => {
  it('normalizeDraft liest robust und verwirft Unbekanntes', () => {
    expect(normalizeDraft(null)).toBeNull();
    expect(normalizeDraft({ version: 2 })).toBeNull();
    const d = normalizeDraft({
      version: 1,
      stepId: 'quatsch',
      firstName: 'Testkind',
      age: 'x',
      interests: ['Malen', 3, 'malen'],
      subjects: [{ key: 'mathe', name: 'Mathe', importNames: ['Mathematik'], rating: 9, color: 'rot' }, { foo: 1 }],
      learning: [{ dimension: 'anfangen', value: 3 }, { dimension: 'gibtsnicht', value: 3 }],
      avatar: 'drache',
      avatarImage: 'data:image/gif;base64,AAAA',
    });
    expect(d).toMatchObject({
      stepId: 'kennenlernen',
      firstName: 'Testkind',
      age: null,
      interests: [],
      learning: [{ dimension: 'anfangen', value: 3 }],
      avatar: null,
      avatarImage: null,
    });
    expect(d?.subjects).toEqual([
      { key: 'mathe', name: 'Mathe', importNames: ['Mathematik'], shortName: null, custom: false, rating: null, color: null },
    ]);
  });

  it('createInitialDraft übernimmt vorhandene Fächer (Mathematik → Mathe-Vorschlag) ohne Dopplung', () => {
    const subject = (id: string, name: string, archived = false): Subject => ({
      id,
      schemaVersion: SCHEMA_VERSIONS.subject,
      createdAt: NOW,
      updatedAt: NOW,
      name,
      shortName: null,
      color: '--color-sky',
      icon: null,
      importNames: [name],
      archived,
    });
    const d = createInitialDraft({
      subjects: [subject('a', 'Mathematik'), subject('b', 'Mathe'), subject('c', 'Werken'), subject('d', 'Kunst', true)],
    });
    expect(d.subjects.map((c) => [c.key, c.name])).toEqual([
      ['mathe', 'Mathe'],
      ['eigen:werken', 'Werken'],
    ]);
  });
});
