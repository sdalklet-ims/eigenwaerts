import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAY_BOUNDS,
  HINT_FREE_MINUTES_LOW,
  HINT_TASK_COUNT_HIGH,
  HINT_TASK_MINUTES_HIGH,
  PLANNING_HINT_MESSAGES,
  computeDayLoad,
  suggestPlanningHint,
  type DayLoad,
} from '../../src/features/calendar/logic';
import { TUESDAY, WEDNESDAY, ev, hort } from './fixtures';

const opts = { date: WEDNESDAY, dayBounds: DEFAULT_DAY_BOUNDS }; // 07:00–20:00 = 780 Min

describe('computeDayLoad', () => {
  it('zählt Aufgabenzeit im Hort nicht doppelt (Hort ist keine zusätzliche Last)', () => {
    const events = [
      ev('schule', 'schule', '08:00', '12:00'),
      ev('a1', 'aufgabe', '13:00', '13:30'), // im Hort
      ev('a2', 'aufgabe', '15:30', '16:30'), // halb im Hort
      ev('a3', 'aufgabe', '18:00', '18:15'), // außerhalb
      ev('spiel', 'spielen', '17:00', '18:00'),
      ev('anderer-tag', 'aufgabe', '13:00', '14:00', { date: TUESDAY }),
    ];
    const load = computeDayLoad(events, [hort('h', '12:00', '16:00')], opts);
    expect(load).toEqual<DayLoad>({
      date: WEDNESDAY,
      dayMinutes: 780,
      taskCount: 3,
      taskMinutes: 30 + 60 + 15,
      taskMinutesInHort: 30 + 30,
      exclusiveMinutes: 240,
      hortMinutes: 240,
      flexibleMinutes: 60,
      freeMinutes: 780 - 240 - 105,
      unplannedMinutes: 780 - 240 - 105 - 60,
    });
  });

  it('ein Hort ohne Aufgaben belastet den Tag nicht', () => {
    const load = computeDayLoad([], [hort('h', '12:00', '16:00')], opts);
    expect(load.freeMinutes).toBe(780);
    expect(load.taskMinutes).toBe(0);
  });

  it('beschneidet auf Tagesgrenzen und zählt Überlappungen nur einmal', () => {
    const events = [ev('frueh', 'schule', '06:00', '08:00'), ev('a', 'aufgabe', '07:30', '08:30')];
    const load = computeDayLoad(events, [], opts);
    expect(load.exclusiveMinutes).toBe(60);
    expect(load.taskMinutes).toBe(60);
    expect(load.freeMinutes).toBe(780 - 90);
  });

  it('Hort-Rahmen aus Serienvorkommen (CalendarEvent mit Klasse rahmen) zählt ebenfalls nur als Rahmen', () => {
    const load = computeDayLoad([ev('h', 'hort', '12:00', '16:00'), ev('a', 'aufgabe', '13:00', '14:00')], [], opts);
    expect(load).toMatchObject({ taskMinutes: 60, taskMinutesInHort: 60, hortMinutes: 240, freeMinutes: 720 });
  });
});

function load(partial: Partial<DayLoad>): DayLoad {
  return {
    date: WEDNESDAY, dayMinutes: 780, taskCount: 1, taskMinutes: 30, taskMinutesInHort: 0,
    exclusiveMinutes: 300, hortMinutes: 0, flexibleMinutes: 0, freeMinutes: 450, unplannedMinutes: 450, ...partial,
  };
}

describe('suggestPlanningHint', () => {
  it('ein normaler Tag bekommt keinen Hinweis', () => {
    expect(suggestPlanningHint(load({}))).toBeNull();
    expect(suggestPlanningHint(load({ taskCount: HINT_TASK_COUNT_HIGH - 1, taskMinutes: HINT_TASK_MINUTES_HIGH - 15 }))).toBeNull();
  });

  it('ohne Aufgaben nie ein Hinweis (keine Daten, keine Aussage)', () => {
    expect(suggestPlanningHint(load({ taskCount: 0, taskMinutes: 0, freeMinutes: 0 }))).toBeNull();
  });

  it('viele Aufgabenminuten', () => {
    expect(suggestPlanningHint(load({ taskCount: 3, taskMinutes: HINT_TASK_MINUTES_HIGH }))).toEqual({
      code: 'viel_vor', message: 'Hast du heute vielleicht etwas viel vor?',
    });
  });

  it('viele Aufgabenblöcke', () => {
    expect(suggestPlanningHint(load({ taskCount: HINT_TASK_COUNT_HIGH, taskMinutes: 75 }))?.message).toBe(
      'Möchtest du eine Aufgabe auf einen anderen Tag verschieben?',
    );
  });

  it('wenig freie Zeit', () => {
    expect(suggestPlanningHint(load({ freeMinutes: HINT_FREE_MINUTES_LOW - 15 }))?.message).toBe(
      'Hast du noch genügend Zeit zum Spielen und Ausruhen?',
    );
    expect(suggestPlanningHint(load({ freeMinutes: HINT_FREE_MINUTES_LOW }))).toBeNull();
  });

  it('nur Fragen, keine Anweisungen', () => {
    for (const m of Object.values(PLANNING_HINT_MESSAGES)) expect(m.endsWith('?')).toBe(true);
  });

  it('ein typischer Schultag mit Hort und zwei Aufgaben löst nichts aus', () => {
    const events = [
      ev('schule', 'schule', '08:00', '13:00'),
      ev('a1', 'aufgabe', '14:00', '14:30'),
      ev('a2', 'aufgabe', '14:30', '15:00'),
      ev('sport', 'sport', '16:30', '17:30'),
    ];
    expect(suggestPlanningHint(computeDayLoad(events, [hort('h', '13:00', '16:00')], opts))).toBeNull();
  });
});
