// Laden der Aufgaben einer Woche (ueber die fertigen Dienste) und React-Hook dazu.
// Neu geladen wird, sobald der gemeinsame Controller eine Aenderung meldet (revision).

import { useEffect, useState } from 'react';
import type { CalendarEvent, Id, ImportConflict, WeekId } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { computeWeekProgress, type GroupedPackages, type WeekProgress } from '../logic';
import { isUnscheduled, loadPackageGroups, loadWeekProgress } from '../services';
import {
  buildPackageInfo,
  buildSubjectSections,
  buildUnscheduledGroups,
  type PackageInfo,
  type SubjectSection,
  type UnscheduledGroup,
} from './view';

export interface HomeworkWeek {
  weekId: WeekId;
  groups: GroupedPackages;
  sections: SubjectSection[];
  unscheduled: UnscheduledGroup[];
  unscheduledCount: number;
  /** Alle (nicht gestrichenen) Pakete der Woche. */
  packageCount: number;
  progress: WeekProgress;
  /** Offene Konflikte dieser Woche. */
  conflicts: ImportConflict[];
  /** Offene Konflikte anderer Wochen (nur Anzahl). */
  otherConflicts: number;
  /** Alle Pakete (wochenuebergreifend), fuer Kalendereintraege mit packageRef. */
  info: Map<Id, PackageInfo>;
  events: Map<Id, CalendarEvent>;
}

const EMPTY_PROGRESS: WeekProgress = computeWeekProgress([], []);

export function emptyHomeworkWeek(weekId: WeekId): HomeworkWeek {
  return {
    weekId,
    groups: { required: [], optional: [] },
    sections: [],
    unscheduled: [],
    unscheduledCount: 0,
    packageCount: 0,
    progress: EMPTY_PROGRESS,
    conflicts: [],
    otherConflicts: 0,
    info: new Map(),
    events: new Map(),
  };
}

export async function loadHomeworkWeek(db: EigenwaertsDatabase, weekId: WeekId): Promise<HomeworkWeek> {
  const repos = createRepositories(db);
  const [groups, progress, open, packages, assignments, subjects, events] = await Promise.all([
    loadPackageGroups(db, weekId),
    loadWeekProgress(db, weekId),
    repos.importConflicts.listOpen(),
    repos.assignmentPackages.list(),
    repos.assignments.list(),
    repos.subjects.list(),
    repos.calendarEvents.list(),
  ]);
  const eventMap = new Map(events.map((e) => [e.id, e]));
  const eventIds = new Set(eventMap.keys());
  const onlyUnscheduled: GroupedPackages = {
    required: groups.required
      .map((g) => ({ ...g, items: g.items.filter((i) => isUnscheduled(i.pkg, eventIds)) }))
      .filter((g) => g.items.length > 0),
    optional: groups.optional
      .map((g) => ({ ...g, items: g.items.filter((i) => isUnscheduled(i.pkg, eventIds)) }))
      .filter((g) => g.items.length > 0),
  };
  const count = (g: GroupedPackages) => [...g.required, ...g.optional].reduce((n, x) => n + x.items.length, 0);
  const conflicts = open.filter((c) => c.weekId === weekId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return {
    weekId,
    groups,
    sections: buildSubjectSections(groups, packages, eventMap),
    unscheduled: buildUnscheduledGroups(onlyUnscheduled),
    unscheduledCount: count(onlyUnscheduled),
    packageCount: count(groups),
    progress,
    conflicts,
    // Nur Aufgaben-Konflikte anderer Wochen; Konflikte zu Klassenarbeiten stehen unter „Arbeiten“.
    otherConflicts: open.filter((c) => c.weekId !== weekId && (c.kind === 'aufgabe-geaendert' || c.kind === 'aufgabe-entfernt')).length,
    info: buildPackageInfo(packages, assignments, subjects),
    events: eventMap,
  };
}

export type HomeworkLoad = { status: 'loading' | 'ready' | 'error'; week: HomeworkWeek };

/** Laedt die Woche neu, wenn sich weekId oder revision aendern. Alte Daten bleiben bis dahin stehen. */
export function useHomeworkWeek(db: EigenwaertsDatabase, weekId: WeekId | null, revision: number): HomeworkLoad {
  const [load, setLoad] = useState<HomeworkLoad>(() => ({ status: 'loading', week: emptyHomeworkWeek(weekId ?? '') }));
  useEffect(() => {
    if (!weekId) return;
    let alive = true;
    loadHomeworkWeek(db, weekId).then(
      (week) => alive && setLoad({ status: 'ready', week }),
      () => alive && setLoad((l) => ({ ...l, status: 'error' })),
    );
    return () => {
      alive = false;
    };
  }, [db, weekId, revision]);
  // Andere Woche gewaehlt, aber noch nicht geladen: nichts Altes falsch zuordnen.
  if (weekId && load.week.weekId !== weekId) return { status: 'loading', week: emptyHomeworkWeek(weekId) };
  return load;
}
