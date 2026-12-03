// Wochenbuch laden (§19): Wochenliste (neueste zuerst, sachliche Zahlen) und eine Woche
// vollstaendig – nur aus lokalen Daten und lokalen Wochenplan-Schnappschuessen.

import type { WeekId } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { loadWeekData } from '../../calendar/state/persistence';
import { buildWeekView } from '../../calendar/state/weekData';
import { listDailyReflections } from '../../daily/services/reflection';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import {
  buildWeekbookWeek,
  collectWeekbookWeekIds,
  summarizeWeekbookWeek,
  weekRangeOf,
  type WeekbookSummary,
  type WeekbookWeek,
} from '../logic';
import { loadAllPackageData, loadWeekReviewInput } from './weekData';
import { listWeeklyReflections } from './weeklyReflection';

/** Alle Wochen bis einschliesslich der laufenden, neueste zuerst, mit kurzer Zusammenfassung. */
export async function listWeekbook(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<WeekbookSummary[]> {
  const today = resolveContext(options).today();
  const [all, weekSnapshots, dailyReflections, weeklyReflections] = await Promise.all([
    loadAllPackageData(db),
    db.getAll('weekSnapshots'),
    listDailyReflections(db, { from: '0000-01-01', to: '9999-12-31' }),
    listWeeklyReflections(db),
  ]);
  const ids = collectWeekbookWeekIds({ ...all, weekSnapshots, dailyReflections, weeklyReflections }, today);
  return ids
    .map((weekId) =>
      summarizeWeekbookWeek({
        weekId,
        today,
        assignments: all.assignments,
        assignmentPackages: all.assignmentPackages,
        exams: all.exams,
        dailyReflections,
        weeklyReflection: weeklyReflections.find((r) => r.weekId === weekId) ?? null,
      }),
    )
    .filter((s): s is WeekbookSummary => s !== null);
}

/** Eine Woche des Wochenbuchs vollstaendig (auch unvollstaendige Wochen); null bei ungueltiger WeekId. */
export async function loadWeekbookWeek(db: EigenwaertsDatabase, weekId: WeekId, options: ServiceOptions = {}): Promise<WeekbookWeek | null> {
  const range = weekRangeOf(weekId);
  if (!range) return null;
  const today = resolveContext(options).today();
  const input = await loadWeekReviewInput(db, weekId, today);
  if (!input) return null;
  const [weekData, snapshot, examReflections, insights] = await Promise.all([
    loadWeekData(db, range.monday),
    createRepositories(db).weekSnapshots.getLatest(weekId),
    db.getAll('examReflections'),
    db.getAll('insights'),
  ]);
  const view = buildWeekView(weekData);
  return buildWeekbookWeek({
    ...input,
    calendar: { events: view.events, horts: view.horts, hortInfo: view.hortInfo },
    snapshot: snapshot ?? null,
    examReflections,
    insights,
  });
}
