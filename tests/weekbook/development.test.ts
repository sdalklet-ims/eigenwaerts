// Langfristige Entwicklung (§21). Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import {
  getLearningCheckIn,
  loadDevelopmentView,
  postponeLearningCheckIn,
  saveLearningCheckIn,
} from '../../src/features/weekbook/services';
import {
  CHECK_IN_MIN_DAYS,
  DEVELOPMENT_TEXTS,
  buildDevelopmentView,
  isLearningCheckInDue,
  learningCheckInQuestions,
} from '../../src/features/weekbook/logic';
import { LEARNING_QUESTIONS } from '../../src/features/profile/logic';
import { SUBJECT_RATING } from '../../src/features/onboarding/logic/content';
import { SCHEMA_VERSIONS, type LearningProfileSnapshot, type Subject } from '../../src/types';
import { allStrings, counterIds } from '../daily/fixtures';

function snap(id: string, date: string, assessments: LearningProfileSnapshot['assessments'], subjectAssessments: LearningProfileSnapshot['subjectAssessments'] = []): LearningProfileSnapshot {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.learningProfileSnapshot,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
    date,
    assessments,
    subjectAssessments,
    note: null,
  };
}

function subject(id: string, name: string, archived = false): Subject {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.subject,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    name,
    shortName: null,
    color: '--color-sky',
    icon: null,
    importNames: [name],
    archived,
  };
}

const START = snap('lp1', '2026-10-01', [
  { dimension: 'hausaufgaben-gern', value: 3 },
  { dimension: 'alleine-arbeiten', value: 1 },
  { dimension: 'einteilen', value: 3 },
  { dimension: 'dranbleiben', value: 5 },
], [{ subjectId: 'fach:mathe', value: 5 }]);
const SUBJECTS = [subject('fach:mathe', 'Mathe'), subject('fach:kunst', 'Kunst', true)];

describe('Wann wird erneut gefragt?', () => {
  it('ohne früheren Schnappschuss nie (keine Daten → keine Aussage)', () => {
    expect(isLearningCheckInDue({ snapshots: [], postponedOn: null, today: '2026-12-03' })).toEqual({ due: false, reason: 'keine-daten', lastDate: null, nextDate: null });
  });

  it('frühestens nach 28 Tagen; „Später“ verschiebt um 14 Tage ohne Druck', () => {
    expect(CHECK_IN_MIN_DAYS).toBe(28);
    expect(isLearningCheckInDue({ snapshots: [START], postponedOn: null, today: '2026-10-28' })).toMatchObject({ due: false, reason: 'zu-frueh', nextDate: '2026-10-29' });
    expect(isLearningCheckInDue({ snapshots: [START], postponedOn: null, today: '2026-10-29' })).toMatchObject({ due: true, reason: 'faellig' });
    expect(isLearningCheckInDue({ snapshots: [START], postponedOn: '2026-11-02', today: '2026-11-10' })).toMatchObject({ due: false, reason: 'zurueckgestellt', nextDate: '2026-11-16' });
    expect(isLearningCheckInDue({ snapshots: [START], postponedOn: '2026-11-02', today: '2026-11-16' })).toMatchObject({ due: true });
    // ein „Später“ von vor dem letzten Schnappschuss zählt nicht
    expect(isLearningCheckInDue({ snapshots: [START], postponedOn: '2026-09-30', today: '2026-10-29' })).toMatchObject({ due: true });
  });
});

describe('Fragen', () => {
  it('einzelne Onboarding-Fragen (vorhandene Texte), früher beantwortete bevorzugt, Fächer nicht archiviert', () => {
    const q = learningCheckInQuestions([START], SUBJECTS);
    const learning = q.filter((x) => x.kind === 'lernen');
    expect(learning.length).toBeLessThanOrEqual(3);
    for (const x of learning) {
      if (x.kind !== 'lernen') continue;
      expect(['hausaufgaben-gern', 'alleine-arbeiten', 'einteilen', 'dranbleiben']).toContain(x.dimension);
      expect(x.question).toBe(LEARNING_QUESTIONS[x.dimension].question);
      expect(x.options.map((o) => o.value)).toEqual([1, 3, 5]);
    }
    const subjects = q.filter((x) => x.kind === 'fach');
    expect(subjects).toEqual([expect.objectContaining({ subjectId: 'fach:mathe', subjectName: 'Mathe', question: SUBJECT_RATING.question })]);
    // Auswahl dreht sich mit der Zahl der Schnappschüsse
    const next = learningCheckInQuestions([START, snap('lp2', '2026-11-01', [{ dimension: 'einteilen', value: 3 }])], SUBJECTS);
    expect(next.filter((x) => x.kind === 'lernen').map((x) => x.key)).not.toEqual(learning.map((x) => x.key));
  });
});

describe('Früher und heute', () => {
  it('Gegenüberstellung je Frage in getrennten Dimensionen, neutral, ohne Score', () => {
    const now = snap('lp2', '2026-11-20', [
      { dimension: 'alleine-arbeiten', value: 5 },
      { dimension: 'einteilen', value: 3 },
    ], [{ subjectId: 'fach:mathe', value: 1 }]);
    const view = buildDevelopmentView([now, START], SUBJECTS);
    expect(view.hasComparison).toBe(true);
    expect(view.groups.map((g) => g.id)).toEqual(['interesse', 'kompetenzerleben', 'selbststaendigkeit', 'aufgabenerledigung']);
    const rows = Object.fromEntries(view.groups.flatMap((g) => g.rows).map((r) => [r.key, r]));
    expect(rows['lernen:alleine-arbeiten']).toMatchObject({
      frueher: { value: 1, emoji: '😕', label: 'Oft mit Hilfe', date: '2026-10-01' },
      heute: { value: 5, emoji: '😊', label: 'Meistens alleine', date: '2026-11-20' },
      changed: true,
      note: DEVELOPMENT_TEXTS.changed,
    });
    expect(rows['lernen:einteilen']).toMatchObject({ changed: false, note: DEVELOPMENT_TEXTS.unchanged });
    // nur einmal beantwortet: keine Aussage
    expect(rows['lernen:dranbleiben']).toMatchObject({ frueher: null, heute: { value: 5 }, changed: null, note: null });
    expect(rows['fach:fach:mathe']).toMatchObject({ question: 'Mathe', changed: true, frueher: { label: 'Mag ich sehr gerne' } });
    const text = allStrings(view).join(' ').toLowerCase();
    for (const w of ['besser', 'schlechter', 'score', 'punkte', 'noten', '%', 'fortschritt']) expect(text).not.toContain(w);
  });

  it('nur ein Schnappschuss oder keiner: keine Gegenüberstellung', () => {
    expect(buildDevelopmentView([START], SUBJECTS).hasComparison).toBe(false);
    expect(buildDevelopmentView([], SUBJECTS)).toMatchObject({ hasComparison: false, groups: [] });
  });
});

describe('Dienste', () => {
  let db: EigenwaertsDatabase;
  const o = (today: string) => ({ today: () => today, clock: () => `${today}T17:00:00.000Z`, makeId: counterIds() });

  beforeEach(async () => {
    db = await freshDb();
    await db.put('learningProfiles', START);
    for (const s of SUBJECTS) await db.put('subjects', s);
  });

  it('fällig → Fragen; Später → nicht mehr; Antworten → neuer Schnappschuss, alter bleibt', async () => {
    expect(await getLearningCheckIn(db, o('2026-10-20'))).toMatchObject({ due: false, questions: [] });
    const due = await getLearningCheckIn(db, o('2026-11-05'));
    expect(due.due).toBe(true);
    expect(due.questions.length).toBeGreaterThan(0);
    await postponeLearningCheckIn(db, o('2026-11-05'));
    expect(await getLearningCheckIn(db, o('2026-11-10'))).toMatchObject({ due: false, reason: 'zurueckgestellt' });
    expect(await saveLearningCheckIn(db, {}, o('2026-11-20'))).toEqual({ ok: true, saved: false });
    expect(await db.count('learningProfiles')).toBe(1);
    const saved = await saveLearningCheckIn(db, { assessments: [{ dimension: 'alleine-arbeiten', value: 3 }] }, o('2026-11-20'));
    expect(saved).toMatchObject({ ok: true, saved: true });
    expect(await db.count('learningProfiles')).toBe(2);
    expect(await db.get('learningProfiles', 'lp1')).toEqual(START);
    expect(await getLearningCheckIn(db, o('2026-11-21'))).toMatchObject({ due: false, reason: 'zu-frueh' });
    const view = await loadDevelopmentView(db);
    expect(view.groups.flatMap((g) => g.rows).find((r) => r.key === 'lernen:alleine-arbeiten')?.changed).toBe(true);
  });
});
