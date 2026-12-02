import { describe, expect, it } from 'vitest';
import {
  INTEREST_OPTIONS,
  LEARNING_STEP_QUESTIONS,
  ONBOARDING_STEPS,
  SUBJECT_RATING,
  SUBJECT_SUGGESTIONS,
  interestEmoji,
  suggestionFor,
} from '../../src/features/onboarding/logic';
import {
  LEARNING_QUESTIONS,
  SMILEYS,
  isSelfAssessmentDimension,
  ratingToSmiley,
  smileyToRating,
} from '../../src/features/profile/logic';
import { SELF_ASSESSMENT_DIMENSIONS, type SelfAssessmentDimension } from '../../src/types';

describe('Onboarding-Inhalt', () => {
  it('hat fünf Schritte in fester Reihenfolge, alle überspringbar', () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual(['kennenlernen', 'interessen', 'faecher', 'lernen', 'gestaltung']);
    expect(ONBOARDING_STEPS.map((s) => s.number)).toEqual([1, 2, 3, 4, 5]);
    for (const s of ONBOARDING_STEPS) expect(s.skipLabel.length).toBeGreaterThan(0);
  });

  it('bietet die Interessen aus dem Konzept, jedes mit Symbol', () => {
    expect(INTEREST_OPTIONS.map((i) => i.label)).toEqual([
      'Spielen', 'Tanzen', 'Malen', 'Basteln', 'Bauen', 'Sport', 'Lesen', 'Musik', 'Freunde treffen', 'Tiere', 'Playmobil',
    ]);
    for (const i of INTEREST_OPTIONS) expect(i.emoji).not.toBe('');
    expect(interestEmoji('malen')).toBe('🎨');
    expect(interestEmoji('Schwimmen')).toBe('⭐');
  });

  it('schlägt die Schulfächer vor und kennt Schreibweisen aus dem Plan', () => {
    expect(SUBJECT_SUGGESTIONS.map((s) => s.name)).toEqual([
      'Mathe', 'Deutsch', 'Sachunterricht', 'Englisch', 'Kunst', 'Musik', 'Sport', 'Religion/Ethik',
    ]);
    expect(suggestionFor('Mathematik')?.key).toBe('mathe');
    expect(suggestionFor('  mathe ')?.key).toBe('mathe');
    expect(suggestionFor('Ethik')?.key).toBe('religion-ethik');
    expect(suggestionFor('Schach')).toBeUndefined();
  });

  it('Fach-Smileys mit den drei Antworttexten', () => {
    expect(SUBJECT_RATING.options.map((o) => [o.emoji, o.label, o.value])).toEqual([
      ['😕', 'Mag ich nicht so gerne', 1],
      ['😐', 'Finde ich ganz okay', 3],
      ['😊', 'Mag ich sehr gerne', 5],
    ]);
  });

  it('stellt die fünf Lernfragen aus dem Konzept, je drei Antworten mit Smiley', () => {
    expect(LEARNING_STEP_QUESTIONS.map((q) => q.question)).toEqual([
      'Machst du gerne Hausaufgaben?',
      'Kannst du gut bei einer Aufgabe bleiben?',
      'Kannst du deine Hausaufgaben gut alleine machen?',
      'Weißt du, womit du anfangen möchtest?',
      'Fällt es dir leicht, deine Aufgaben einzuteilen?',
    ]);
    for (const q of LEARNING_STEP_QUESTIONS) {
      expect(q.options.map((o) => o.emoji)).toEqual(['😕', '😐', '😊']);
      expect(q.options.map((o) => o.value)).toEqual([1, 3, 5]);
      for (const o of q.options) expect(o.label.length).toBeGreaterThan(0);
    }
  });

  it('enthält keine wertenden oder Druck-Wörter', () => {
    const all = JSON.stringify({ ONBOARDING_STEPS, LEARNING_QUESTIONS, SUBJECT_RATING, INTEREST_OPTIONS });
    expect(all).not.toMatch(/schlecht|faul|versag|anstreng|fleißig|muss(t)? du|Note|Punkte/i);
  });
});

describe('Smiley ↔ Rating', () => {
  it('😕=1, 😐=3, 😊=5 und zurück', () => {
    expect(SMILEYS.map((s) => [s.emoji, s.value])).toEqual([['😕', 1], ['😐', 3], ['😊', 5]]);
    expect(smileyToRating('nicht-so')).toBe(1);
    expect(smileyToRating('okay')).toBe(3);
    expect(smileyToRating('sehr')).toBe(5);
    expect([1, 2, 3, 4, 5].map((v) => ratingToSmiley(v)?.emoji)).toEqual(['😕', '😕', '😐', '😊', '😊']);
    expect(ratingToSmiley(0)).toBeNull();
    expect(ratingToSmiley('5')).toBeNull();
  });
});

describe('SelfAssessmentDimension (additiv erweitert)', () => {
  it('alte Dimensionen bleiben gültig, neue sind dazugekommen', () => {
    const old: SelfAssessmentDimension[] = ['anfangen', 'dranbleiben', 'zeit-einschaetzen', 'ordnung', 'hilfe-holen', 'pausen'];
    expect(SELF_ASSESSMENT_DIMENSIONS.slice(0, 6)).toEqual(old);
    for (const d of old) expect(isSelfAssessmentDimension(d)).toBe(true);
    for (const d of ['hausaufgaben-gern', 'alleine-arbeiten', 'einteilen']) expect(isSelfAssessmentDimension(d)).toBe(true);
    expect(isSelfAssessmentDimension('mut')).toBe(false);
    // jede Dimension hat einen Fragetext
    for (const d of SELF_ASSESSMENT_DIMENSIONS) expect(LEARNING_QUESTIONS[d].question).toMatch(/\?$/);
  });
});
