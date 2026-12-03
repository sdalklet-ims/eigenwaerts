// „Meine Entdeckungen“ (§20). Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { exportAll, importAll, type EigenwaertsDatabase } from '../../src/storage';
import {
  addOwnInsight,
  decideInsight,
  deleteInsight,
  editInsight,
  listInsights,
  refreshInsightSuggestions,
} from '../../src/features/weekbook/services';
import {
  INSIGHT_MIN_DAYS_BETWEEN,
  INSIGHT_RULES,
  INSIGHT_RULE_PAUSE_DAYS,
  generateInsightSuggestions,
  type InsightGenerationInput,
} from '../../src/features/weekbook/logic';
import {
  APP_SETTINGS_ID,
  SCHEMA_VERSIONS,
  type DailyReflection,
  type DailyHelpedOption,
  type ExamReflection,
  type PersonalInsight,
  type WeeklyReflection,
} from '../../src/types';
import { counterIds } from '../daily/fixtures';

function daily(date: string, helped: DailyHelpedOption[], extra: Partial<DailyReflection> = {}): DailyReflection {
  return {
    id: `tagesreflexion:${date}`,
    schemaVersion: SCHEMA_VERSIONS.dailyReflection,
    createdAt: `${date}T16:00:00.000Z`,
    updatedAt: `${date}T16:00:00.000Z`,
    date,
    mood: null,
    wentWell: null,
    wasHard: null,
    helpedMe: null,
    packageIds: [],
    helpedOptions: helped,
    ...extra,
  };
}

function examRefl(id: string, date: string, extra: Partial<ExamReflection>): ExamReflection {
  return {
    id,
    schemaVersion: SCHEMA_VERSIONS.examReflection,
    createdAt: `${date}T16:00:00.000Z`,
    updatedAt: `${date}T16:00:00.000Z`,
    examId: `EX-${id}`,
    date,
    feltPrepared: null,
    whatHelped: null,
    nextTime: null,
    ...extra,
  };
}

function weekly(weekId: string, extra: Partial<WeeklyReflection>): WeeklyReflection {
  return {
    id: `wochenreflexion:${weekId}`,
    schemaVersion: SCHEMA_VERSIONS.weeklyReflection,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    weekId,
    mood: null,
    proudOf: null,
    wasHard: null,
    nextWeekIdea: null,
    ...extra,
  };
}

const NOW = '2026-12-04T12:00:00.000Z';
const TODAY = '2026-12-04';
// Pausen an drei Tagen in zwei Wochen (KW48, KW49)
const PAUSES = [daily('2026-11-24', ['pause']), daily('2026-11-26', ['pause', 'ruhe']), daily('2026-12-01', ['pause'])];

function input(extra: Partial<InsightGenerationInput> = {}): InsightGenerationInput {
  return { dailyReflections: PAUSES, examReflections: [], weeklyReflections: [], insights: [], memos: [], now: NOW, today: TODAY, ...extra };
}

describe('Regeln (rein, deterministisch)', () => {
  it('jede Regel hat eine ID und eine vorsichtige Beobachtung als Text', () => {
    expect(new Set(INSIGHT_RULES.map((r) => r.id)).size).toBe(INSIGHT_RULES.length);
    for (const r of INSIGHT_RULES) expect(r.text).toMatch(/^Du hast (mehrmals|in mehreren Wochen|öfter) /);
  });

  it('mit genug Angaben: ein Vorschlag mit Quellen', () => {
    const out = generateInsightSuggestions(input());
    expect(out).toEqual([
      {
        ruleId: 'pausen-geholfen',
        text: 'Du hast mehrmals erzählt, dass dir Pausen geholfen haben.',
        sources: PAUSES.map((r) => ({ type: 'dailyReflection', id: r.id })),
        evidenceCount: 3,
        weekCount: 2,
      },
    ]);
    expect(generateInsightSuggestions(input())).toEqual(out);
  });

  it('keine Daten → keine Aussage; zu wenige Angaben oder nur eine Woche → nichts', () => {
    expect(generateInsightSuggestions(input({ dailyReflections: [] }))).toEqual([]);
    expect(generateInsightSuggestions(input({ dailyReflections: PAUSES.slice(0, 2) }))).toEqual([]);
    const oneWeek = [daily('2026-11-30', ['pause']), daily('2026-12-01', ['pause']), daily('2026-12-02', ['pause'])];
    expect(generateInsightSuggestions(input({ dailyReflections: oneWeek }))).toEqual([]);
    // zu alte Angaben zählen nicht
    const old = PAUSES.map((r) => ({ ...r, date: r.date.replace('2026-1', '2026-0') }));
    expect(generateInsightSuggestions(input({ dailyReflections: old }))).toEqual([]);
  });

  it('Quellen aus Prüfungs- und Wochenreflexionen', () => {
    const plan = generateInsightSuggestions(
      input({
        dailyReflections: [daily('2026-11-18', ['mein-plan'])],
        examReflections: [examRefl('a', '2026-11-20', { planHelped: 'ja' }), examRefl('b', '2026-12-02', { helpedOptions: ['lernplan'] })],
      }),
    );
    // Pausen-Regel steht zuerst, hat hier aber nur 0 Angaben
    expect(plan[0]).toMatchObject({ ruleId: 'eigener-plan-geholfen', evidenceCount: 3, weekCount: 2 });
    expect(plan[0]?.sources.map((s) => s.type)).toEqual(['dailyReflection', 'examReflection', 'examReflection']);
    const small = generateInsightSuggestions(
      input({
        dailyReflections: [daily('2026-11-25', [], { tomorrowDifferent: 'kleinere-pakete' }), daily('2026-12-02', ['kleine-aufgaben'])],
        weeklyReflections: [weekly('2026-KW47', { nextWeekOptions: ['kleinere-pakete'] })],
      }),
    );
    expect(small[0]).toMatchObject({ ruleId: 'kleine-pakete', evidenceCount: 3 });
    expect(small[0]?.sources).toContainEqual({ type: 'weeklyReflection', id: 'wochenreflexion:2026-KW47' });
  });

  it('gelegentlich: höchstens ein offener Vorschlag und Abstand zwischen Vorschlägen', () => {
    const open: PersonalInsight = {
      id: 'e1',
      schemaVersion: 1,
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z',
      text: 'x',
      ruleId: 'ruhe-geholfen',
      sources: [],
      status: 'vorgeschlagen',
      decidedAt: null,
    };
    expect(generateInsightSuggestions(input({ insights: [open] }))).toEqual([]);
    const recent = { ruleId: 'ruhe-geholfen', lastSuggestedAt: '2026-11-25T10:00:00.000Z', closedAt: '2026-11-26T10:00:00.000Z' };
    expect(generateInsightSuggestions(input({ memos: [recent] }))).toEqual([]);
    const longAgo = { ...recent, lastSuggestedAt: '2026-11-10T10:00:00.000Z' };
    expect(generateInsightSuggestions(input({ memos: [longAgo] }))).toHaveLength(1);
    expect(INSIGHT_MIN_DAYS_BETWEEN).toBeGreaterThanOrEqual(7);
  });

  it('abgelehnte Regel: Pause und danach nur mit neuen Angaben', () => {
    const declined: PersonalInsight = {
      id: 'e1',
      schemaVersion: 1,
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-02T10:00:00.000Z',
      text: 'x',
      ruleId: 'pausen-geholfen',
      sources: [],
      status: 'abgelehnt',
      decidedAt: '2026-11-25T10:00:00.000Z',
    };
    // innerhalb der Pause: nichts (keine andere Regel hat genug Angaben)
    expect(generateInsightSuggestions(input({ insights: [declined] }))).toEqual([]);
    // nach der Pause zählen nur Angaben nach der Ablehnung
    const later = { ...declined, decidedAt: '2026-09-02T10:00:00.000Z' };
    expect(generateInsightSuggestions(input({ insights: [later] }))).toHaveLength(1);
    const onlyOldEvidence = { ...declined, decidedAt: '2026-11-27T10:00:00.000Z' };
    const after = generateInsightSuggestions(input({ insights: [onlyOldEvidence], now: '2027-01-30T12:00:00.000Z', today: '2027-01-30' }));
    expect(after).toEqual([]);
    expect(INSIGHT_RULE_PAUSE_DAYS).toBeGreaterThanOrEqual(28);
  });

  it('bestätigte Regel wird nicht doppelt vorgeschlagen', () => {
    const confirmed: PersonalInsight = {
      id: 'e1',
      schemaVersion: 1,
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-01T10:00:00.000Z',
      text: 'x',
      ruleId: 'pausen-geholfen',
      sources: [],
      status: 'geaendert',
      decidedAt: '2026-09-01T10:00:00.000Z',
    };
    expect(generateInsightSuggestions(input({ insights: [confirmed] }))).toEqual([]);
  });
});

describe('Entdeckungen speichern', () => {
  let db: EigenwaertsDatabase;
  let makeId = counterIds();
  const o = (now = NOW, today = TODAY) => ({ clock: () => now, today: () => today, makeId });

  beforeEach(async () => {
    db = await freshDb();
    makeId = counterIds();
    for (const r of PAUSES) await db.put('dailyReflections', r);
  });

  it('Vorschlag anlegen, bestätigen; Liste ohne abgelehnte', async () => {
    const s = await refreshInsightSuggestions(db, o());
    expect(s).toMatchObject({ status: 'vorgeschlagen', ruleId: 'pausen-geholfen', decidedAt: null });
    expect(await refreshInsightSuggestions(db, o())).toBeNull(); // schon einer offen
    expect((await listInsights(db)).suggestion?.id).toBe(s?.id);
    const settings = await db.get('settings', APP_SETTINGS_ID);
    expect(settings?.insightRuleMemos).toEqual([{ ruleId: 'pausen-geholfen', lastSuggestedAt: NOW, closedAt: null }]);
    const ok = await decideInsight(db, s?.id ?? '', 'bestaetigt', o());
    expect(ok).toMatchObject({ ok: true, insight: { status: 'bestaetigt', decidedAt: NOW } });
    expect(await listInsights(db)).toMatchObject({ suggestion: null, mine: [{ status: 'bestaetigt' }] });
    expect(await decideInsight(db, s?.id ?? '', 'abgelehnt', o())).toMatchObject({ ok: false });
  });

  it('ablehnen: verschwindet aus der Liste und kommt nicht sofort wieder', async () => {
    const s = await refreshInsightSuggestions(db, o());
    await decideInsight(db, s?.id ?? '', 'abgelehnt', o());
    expect(await listInsights(db)).toEqual({ suggestion: null, mine: [] });
    for (const r of [daily('2026-12-10', ['pause']), daily('2026-12-17', ['pause']), daily('2026-12-18', ['pause'])]) await db.put('dailyReflections', r);
    expect(await refreshInsightSuggestions(db, o('2026-12-28T12:00:00.000Z', '2026-12-28'))).toBeNull();
    // nach der Pause und mit neuen Angaben wieder möglich
    for (const r of [daily('2027-01-25', ['pause']), daily('2027-02-02', ['pause'])]) await db.put('dailyReflections', r);
    const again = await refreshInsightSuggestions(db, o('2027-02-03T12:00:00.000Z', '2027-02-03'));
    expect(again?.ruleId).toBe('pausen-geholfen');
  });

  it('ändern (eigener Text) und löschen; gelöschte verschwinden vollständig', async () => {
    const s = await refreshInsightSuggestions(db, o());
    const edited = await editInsight(db, s?.id ?? '', '  Kurze Pausen helfen mir.  ', o());
    expect(edited).toMatchObject({ ok: true, insight: { status: 'geaendert', text: 'Kurze Pausen helfen mir.' } });
    expect(await editInsight(db, s?.id ?? '', '   ', o())).toMatchObject({ ok: false });
    expect(await editInsight(db, s?.id ?? '', 'x'.repeat(201), o())).toMatchObject({ ok: false });
    expect(await deleteInsight(db, s?.id ?? '', o())).toEqual({ ok: true, deleted: true });
    expect(await db.count('insights')).toBe(0);
    expect(await deleteInsight(db, 'gibt-es-nicht', o())).toEqual({ ok: true, deleted: false });
    // gelöschte Regel kommt nicht sofort wieder
    expect(await refreshInsightSuggestions(db, o('2026-12-30T12:00:00.000Z', '2026-12-30'))).toBeNull();
    expect((await db.get('settings', APP_SETTINGS_ID))?.insightRuleMemos?.[0]?.closedAt).toBe(NOW);
  });

  it('eigene Entdeckung: Quelle „selbst“, bestätigt, änderbar', async () => {
    const own = await addOwnInsight(db, 'Mit Musik lese ich gern.', o());
    expect(own).toMatchObject({ ok: true, insight: { ruleId: null, sources: [{ type: 'selbst' }], status: 'bestaetigt' } });
    expect(await addOwnInsight(db, '', o())).toMatchObject({ ok: false });
    if (!own.ok) return;
    const ed = await editInsight(db, own.insight.id, 'Mit leiser Musik lese ich gern.', o());
    expect(ed).toMatchObject({ ok: true, insight: { status: 'bestaetigt' } });
    expect((await listInsights(db)).mine.map((i) => i.text)).toEqual(['Mit leiser Musik lese ich gern.']);
  });

  it('Datensicherung: Entdeckungen und Merkzettel bleiben erhalten', async () => {
    const s = await refreshInsightSuggestions(db, o());
    await decideInsight(db, s?.id ?? '', 'abgelehnt', o());
    await addOwnInsight(db, 'Draußen denken klappt.', o());
    const backup = JSON.parse(JSON.stringify(await exportAll(db, NOW)));
    const other = await freshDb();
    expect((await importAll(other, backup)).ok).toBe(true);
    expect(await other.getAll('insights')).toEqual(await db.getAll('insights'));
    expect(await other.getAll('settings')).toEqual(await db.getAll('settings'));
  });
});
