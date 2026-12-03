// Wochenreflexion (§18). Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { exportAll, importAll, type EigenwaertsDatabase } from '../../src/storage';
import {
  getWeeklyReflection,
  hidePlanningIdeas,
  listWeeklyReflections,
  loadPlanningIdeas,
  saveWeeklyReflection,
} from '../../src/features/weekbook/services';
import {
  NEXT_WEEK_OPTION_IDS,
  WEEKLY_REFLECTION_ORDER,
  WEEKLY_REFLECTION_QUESTIONS,
  effectiveWeeklySatisfaction,
  hasAnyWeeklyAnswer,
  mergeWeeklyReflection,
  normalizeWeeklyReflection,
  planningIdeasFrom,
  previousWeekId,
  toggleNextWeekOption,
  weeklyReflectionId,
} from '../../src/features/weekbook/logic';
import { SCHEMA_VERSIONS, type WeeklyReflection } from '../../src/types';
import { KW49, T0, WED, opts } from '../daily/fixtures';

const KW48 = '2026-KW48';
const KW50 = '2026-KW50';

function legacyWeek(weekId: string, extra: Partial<WeeklyReflection> = {}): WeeklyReflection {
  return {
    id: `woche:${weekId}`,
    schemaVersion: SCHEMA_VERSIONS.weeklyReflection,
    createdAt: T0,
    updatedAt: T0,
    weekId,
    mood: 4,
    proudOf: 'Den Plan selbst gemacht.',
    wasHard: null,
    nextWeekIdea: 'Früher anfangen',
    ...extra,
  };
}

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

describe('Wochenreflexion – Logik', () => {
  it('drei Smiley-Fragen (😕 1, 😐 3, 😊 5) und die Optionen für nächste Woche', () => {
    expect(WEEKLY_REFLECTION_ORDER).toEqual(['satisfaction', 'freeTime', 'splitting', 'nextWeek']);
    for (const id of ['satisfaction', 'freeTime', 'splitting'] as const) {
      expect(WEEKLY_REFLECTION_QUESTIONS[id].options.map((o) => [o.emoji, o.value])).toEqual([
        ['😕', 1],
        ['😐', 3],
        ['😊', 5],
      ]);
    }
    expect(WEEKLY_REFLECTION_QUESTIONS.satisfaction.text).toBe('Wie zufrieden bist du mit deinem Wochenplan?');
    expect(WEEKLY_REFLECTION_QUESTIONS.freeTime.text).toBe('Hattest du genug Zeit zum Spielen und Ausruhen?');
    expect(WEEKLY_REFLECTION_QUESTIONS.splitting.text).toBe('Wie hat das Aufteilen deiner Aufgaben funktioniert?');
    expect(WEEKLY_REFLECTION_QUESTIONS.nextWeek.options.map((o) => o.label)).toEqual([
      'Meine Aufgaben besser verteilen',
      'Mehr Aufgaben im Hort machen',
      'Mehr Zeit für einzelne Aufgaben einplanen',
      'Kleinere Aufgabenpakete machen',
      'Mehr freie Zeit lassen',
      'Alles ungefähr genauso machen',
      'Das weiß ich noch nicht',
    ]);
    expect(NEXT_WEEK_OPTION_IDS).toHaveLength(7);
  });

  it('Mehrfachauswahl: „genauso“ und „weiß nicht“ stehen nur allein', () => {
    let sel = toggleNextWeekOption([], 'kleinere-pakete');
    sel = toggleNextWeekOption(sel, 'besser-verteilen');
    expect(sel).toEqual(['besser-verteilen', 'kleinere-pakete']);
    expect(toggleNextWeekOption(sel, 'genauso')).toEqual(['genauso']);
    expect(toggleNextWeekOption(['weiss-nicht'], 'mehr-im-hort')).toEqual(['mehr-im-hort']);
    expect(toggleNextWeekOption(sel, 'kleinere-pakete')).toEqual(['besser-verteilen']);
    const bad = mergeWeeklyReflection(undefined, KW49, { nextWeekOptions: ['genauso', 'mehr-freie-zeit'] }, WED, T0);
    expect(bad.ok).toBe(false);
    const unknown = mergeWeeklyReflection(undefined, KW49, { nextWeekOptions: ['irgendwas' as never] }, WED, T0);
    expect(unknown.ok).toBe(false);
  });

  it('ungültige Werte, ungültige Woche und künftige Wochen werden abgewiesen', () => {
    expect(mergeWeeklyReflection(undefined, KW49, { satisfaction: 7 as never }, WED, T0).ok).toBe(false);
    expect(mergeWeeklyReflection(undefined, '2026-KW99', { satisfaction: 5 }, WED, T0).ok).toBe(false);
    expect(mergeWeeklyReflection(undefined, KW50, { satisfaction: 5 }, WED, T0).ok).toBe(false);
    expect(mergeWeeklyReflection(undefined, KW49, { nextWeekOwn: 'x'.repeat(201) }, WED, T0).ok).toBe(false);
  });

  it('ältere Datensätze bleiben gültig; mood ist Rückfall für satisfaction', () => {
    const old = legacyWeek(KW48);
    expect(hasAnyWeeklyAnswer(old)).toBe(true);
    expect(effectiveWeeklySatisfaction(old)).toBe(4);
    const n = normalizeWeeklyReflection(old);
    expect(n).toMatchObject({ satisfaction: null, freeTime: null, splitting: null, nextWeekOptions: [], nextWeekOwn: null, proudOf: 'Den Plan selbst gemacht.' });
    const merged = mergeWeeklyReflection(old, KW48, { freeTime: 5 }, WED, '2026-12-02T12:00:00.000Z');
    expect(merged.ok && merged.reflection).toMatchObject({ id: 'woche:2026-KW48', mood: 4, proudOf: 'Den Plan selbst gemacht.', freeTime: 5 });
    // ältere eigene Idee erscheint bei der Planung
    expect(planningIdeasFrom(old)?.ideas).toEqual([{ id: 'eigene', label: 'Früher anfangen' }]);
  });
});

describe('Wochenreflexion – Speichern', () => {
  it('Überspringen speichert nichts; leere Reflexion wird nie angelegt', async () => {
    expect(await saveWeeklyReflection(db, KW49, {}, opts())).toEqual({ ok: true, saved: false, reflection: null });
    expect(await saveWeeklyReflection(db, KW49, { satisfaction: null, nextWeekOptions: [], nextWeekOwn: '  ' }, opts())).toMatchObject({ saved: false });
    expect(await saveWeeklyReflection(db, KW49, { showInPlanning: false }, opts())).toMatchObject({ saved: false });
    expect(await db.count('weeklyReflections')).toBe(0);
  });

  it('jede Antwort sofort speicherbar, eine je Woche, idempotent', async () => {
    const a = await saveWeeklyReflection(db, KW49, { satisfaction: 5 }, opts());
    expect(a).toMatchObject({ ok: true, saved: true });
    expect(a.ok && a.reflection?.id).toBe(weeklyReflectionId(KW49));
    const b = await saveWeeklyReflection(db, KW49, { splitting: 3, nextWeekOptions: ['mehr-freie-zeit', 'kleinere-pakete'] }, opts(WED, '2026-12-02T18:00:00.000Z'));
    expect(b.ok && b.reflection).toMatchObject({ satisfaction: 5, splitting: 3, nextWeekOptions: ['kleinere-pakete', 'mehr-freie-zeit'] });
    const c = await saveWeeklyReflection(db, KW49, { splitting: 3 }, opts(WED, '2026-12-02T19:00:00.000Z'));
    expect(c).toMatchObject({ ok: true, saved: false });
    expect(await db.count('weeklyReflections')).toBe(1);
    expect((await getWeeklyReflection(db, KW49))?.updatedAt).toBe('2026-12-02T18:00:00.000Z');
  });

  it('auch für vergangene und laufende Wochen (nicht nur freitags)', async () => {
    // Mittwoch der laufenden Woche
    expect(await saveWeeklyReflection(db, KW49, { freeTime: 1 }, opts(WED))).toMatchObject({ saved: true });
    // Wochen später für eine vergangene Woche
    expect(await saveWeeklyReflection(db, KW48, { freeTime: 3 }, opts('2027-01-20'))).toMatchObject({ saved: true });
    expect((await listWeeklyReflections(db)).map((r) => r.weekId)).toEqual([KW49, KW48]);
  });

  it('Altbestand mit anderer ID wird ergänzt, nicht verdoppelt', async () => {
    await db.put('weeklyReflections', legacyWeek(KW48));
    const r = await saveWeeklyReflection(db, KW48, { satisfaction: 3 }, opts());
    expect(r.ok && r.reflection?.id).toBe('woche:2026-KW48');
    expect(await db.count('weeklyReflections')).toBe(1);
  });

  it('Ideen der Vorwoche für die Montagsplanung; „Weiß ich nicht“ ist keine Idee; abschaltbar', async () => {
    expect(previousWeekId(KW50)).toBe(KW49);
    expect(previousWeekId('2027-KW01')).toBe('2026-KW53');
    expect(await loadPlanningIdeas(db, KW50)).toBeNull();
    await saveWeeklyReflection(db, KW49, { nextWeekOptions: ['weiss-nicht'] }, opts());
    expect(await loadPlanningIdeas(db, KW50)).toBeNull();
    await saveWeeklyReflection(db, KW49, { nextWeekOptions: ['kleinere-pakete', 'mehr-im-hort'], nextWeekOwn: 'Lesen am Morgen' }, opts());
    const ideas = await loadPlanningIdeas(db, KW50);
    expect(ideas).toEqual({
      fromWeekId: KW49,
      reflectionId: weeklyReflectionId(KW49),
      ideas: [
        { id: 'mehr-im-hort', label: 'Mehr Aufgaben im Hort machen' },
        { id: 'kleinere-pakete', label: 'Kleinere Aufgabenpakete machen' },
        { id: 'eigene', label: 'Lesen am Morgen' },
      ],
    });
    await hidePlanningIdeas(db, KW49, opts());
    expect(await loadPlanningIdeas(db, KW50)).toBeNull();
    expect((await getWeeklyReflection(db, KW49))?.nextWeekOptions).toEqual(['mehr-im-hort', 'kleinere-pakete']);
  });

  it('Datensicherung: neue Felder bleiben erhalten, alte Datensätze bleiben gültig', async () => {
    await saveWeeklyReflection(db, KW49, { satisfaction: 5, freeTime: 1, splitting: 3, nextWeekOptions: ['genauso'], nextWeekOwn: 'Mehr draußen', showInPlanning: false }, opts());
    await db.put('weeklyReflections', legacyWeek(KW48));
    const backup = JSON.parse(JSON.stringify(await exportAll(db, '2026-12-02T20:00:00.000Z')));
    const other = await freshDb();
    expect((await importAll(other, backup)).ok).toBe(true);
    expect(await other.getAll('weeklyReflections')).toEqual(await db.getAll('weeklyReflections'));
    expect(await getWeeklyReflection(other, KW49)).toMatchObject({ freeTime: 1, nextWeekOwn: 'Mehr draußen', showInPlanning: false });
    expect((await getWeeklyReflection(other, KW48))?.satisfaction).toBeUndefined();
  });
});
