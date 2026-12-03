// Alle kindgerichteten Texte des Wochenbuchs: kurz, freundlich, nie wertend.
import { describe, expect, it } from 'vitest';
import * as texts from '../../src/features/weekbook/logic/texts';
import { INSIGHT_RULES } from '../../src/features/weekbook/logic';
import { allStrings, expectFriendly } from '../daily/fixtures';

/** Zusätzlich verboten im Wochenbuch: Bewertung, Rangliste, Noten, Gamification, Lob-Übermaß. */
const EXTRA_FORBIDDEN = [/\bnoten?\b/i, /beste/i, /schlechteste/i, /rangliste/i, /\bplatz\b/i, /rekord/i, /abzeichen/i, /streak/i, /super/i, /perfekt/i, /toll/i, /\bdu bist\b/i];

function sampleStrings(): string[] {
  const fromConstants = Object.values(texts).flatMap((v) => allStrings(v));
  const fromFunctions = [
    texts.formatMinutes(0),
    texts.formatMinutes(75),
    texts.weekTitle('2026-KW49'),
    texts.requiredDoneText(1, 1),
    texts.requiredDoneText(2, 5),
    texts.requiredOpenText(0, 3),
    texts.requiredOpenText(1, 3),
    texts.requiredOpenText(2, 3),
    texts.optionalDoneText(0, 1),
    texts.optionalDoneText(1, 2),
    texts.subjectAssignmentsText('Mathe', 1, 2),
    texts.dayDistributionText('Mi', 2, 1),
    texts.plannedTimeText(90),
    texts.reportedTimeText(1, 30),
    texts.reportedTimeText(2, 70),
    texts.plannedOnReportedDaysText(60),
    texts.plannedLocationText('hort', 1),
    texts.plannedLocationText('zuhause', 2),
    ...(['hort', 'zuhause', 'beides', 'weiss-nicht'] as const).map((l) => texts.reportedLocationText(l, 2)),
    texts.dailyReflectionCountText(1),
    texts.dailyReflectionCountText(3),
    texts.examCountText(1),
    texts.examCountText(2),
    texts.WEEKLY_REFLECTION_MESSAGES.ownTooLong(200),
    texts.INSIGHT_MESSAGES.tooLong(200),
  ];
  return [...fromConstants, ...fromFunctions].filter((s): s is string => typeof s === 'string');
}

describe('Texte des Wochenbuchs', () => {
  it('ohne Druck-, Vorwurfs- und Wertungswörter, ohne Prozent', () => {
    const strings = sampleStrings();
    expect(strings.length).toBeGreaterThan(80);
    for (const s of strings) {
      expectFriendly(s);
      for (const re of EXTRA_FORBIDDEN) expect(s, `„${s}“ passt nicht (${re})`).not.toMatch(re);
    }
  });

  it('Entwicklung: keine Richtung („besser/schlechter“), keine Schlussfolgerung', () => {
    for (const s of [...allStrings(texts.DEVELOPMENT_TEXTS), ...allStrings(texts.DEVELOPMENT_GROUP_TITLES)]) {
      expect(s).not.toMatch(/besser|schlechter|weniger|mehr|gestiegen|gesunken|fähig|begabt|schwach|stark/i);
    }
  });

  it('Entdeckungen sind Beobachtungen aus eigenen Angaben, keine Eigenschaften', () => {
    for (const r of INSIGHT_RULES) {
      expect(r.text).toMatch(/erzählt|angegeben|gewählt/);
      expect(r.text).not.toMatch(/du bist|immer|nie\b|typ|charakter/i);
    }
  });

  it('kurz: keine Zeile länger als 120 Zeichen', () => {
    for (const s of sampleStrings()) expect(s.length, s).toBeLessThanOrEqual(120);
  });
});
