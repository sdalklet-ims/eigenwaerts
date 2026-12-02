// Laden der Klassenarbeiten (ueber die fertigen Dienste) und React-Hooks dazu.
// Neu geladen wird, sobald der gemeinsame Controller eine Aenderung meldet (revision).

import { useEffect, useState } from 'react';
import type { CalendarEvent, Exam, ExamReflection, Id, IsoDate, Subject } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import type { PackageBlockInfo } from '../../calendar/state/weekData';
import type { ExamConflictView, ExamCalendarItem, ExamOverview } from '../logic';
import {
  examCalendarItems,
  listExamConflicts,
  listUnscheduledExamPackages,
  loadExamBlockInfo,
  loadExamOverview,
  type UnscheduledExamGroup,
} from '../services';
import type { ExamView } from '../components/types';
import { buildExamPackageInfo, toExamView, type ExamPackageInfo } from './view';

// ----------------------------------------------------------------- Tab „Arbeiten“

export interface ExamsTabData {
  overview: ExamOverview;
  views: Map<Id, ExamView>;
  exams: Map<Id, Exam>;
  infos: Map<Id, ExamPackageInfo>;
  events: Map<Id, CalendarEvent>;
  conflicts: ExamConflictView[];
  reflections: Map<Id, ExamReflection>;
  subjects: Subject[];
}

export function emptyExamsTab(): ExamsTabData {
  return {
    overview: { upcoming: [], past: [], reflectionDueIds: [] },
    views: new Map(),
    exams: new Map(),
    infos: new Map(),
    events: new Map(),
    conflicts: [],
    reflections: new Map(),
    subjects: [],
  };
}

export async function loadExamsTab(db: EigenwaertsDatabase, today: IsoDate): Promise<ExamsTabData> {
  const [overview, exams, packages, events, subjects, conflicts, reflections] = await Promise.all([
    loadExamOverview(db, { today: () => today }),
    db.getAll('exams'),
    db.getAll('examLearningPackages'),
    db.getAll('calendarEvents'),
    db.getAll('subjects') as Promise<Subject[]>,
    listExamConflicts(db),
    db.getAll('examReflections'),
  ]);
  const eventMap = new Map(events.map((e) => [e.id, e]));
  const views = new Map<Id, ExamView>();
  for (const item of [...overview.upcoming, ...overview.past]) views.set(item.exam.id, toExamView(item, packages, eventMap, subjects));
  const reflectionMap = new Map<Id, ExamReflection>();
  for (const r of reflections.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) reflectionMap.set(r.examId, r);
  return {
    overview,
    views,
    exams: new Map(exams.map((e) => [e.id, e])),
    infos: buildExamPackageInfo(packages, exams, subjects),
    events: eventMap,
    conflicts,
    reflections: reflectionMap,
    subjects,
  };
}

export type ExamsTabLoad = { status: 'loading' | 'ready' | 'error'; data: ExamsTabData };

export function useExamsTab(db: EigenwaertsDatabase, revision: number, today: IsoDate): ExamsTabLoad {
  const [load, setLoad] = useState<ExamsTabLoad>(() => ({ status: 'loading', data: emptyExamsTab() }));
  useEffect(() => {
    let alive = true;
    loadExamsTab(db, today).then(
      (data) => alive && setLoad({ status: 'ready', data }),
      () => alive && setLoad((l) => ({ ...l, status: 'error' })),
    );
    return () => {
      alive = false;
    };
  }, [db, revision, today]);
  return load;
}

// ----------------------------------------------------------------- Kalender

export interface ExamPlanning {
  monday: IsoDate;
  /** Alle Lernpakete (wochenuebergreifend), fuer Eintraege mit packageRef und die Leiste. */
  infos: Map<Id, ExamPackageInfo>;
  /** Alle Kalendereintraege der Lernpakete (auch anderer Wochen). */
  events: Map<Id, CalendarEvent>;
  /** Darstellung im Raster (loadExamBlockInfo). */
  resolve: (event: Pick<CalendarEvent, 'packageRef'>) => PackageBlockInfo | null;
  /** Pruefungstermine der angezeigten Woche (Tageshinweis / Zeitmarke). */
  items: ExamCalendarItem[];
  /** „Noch einzuplanen“ fuer Lernpakete, ab heute wochenuebergreifend. */
  unscheduled: UnscheduledExamGroup[];
  unscheduledCount: number;
  subjects: Subject[];
}

export function emptyExamPlanning(monday: IsoDate): ExamPlanning {
  return { monday, infos: new Map(), events: new Map(), resolve: () => null, items: [], unscheduled: [], unscheduledCount: 0, subjects: [] };
}

export async function loadExamPlanning(db: EigenwaertsDatabase, monday: IsoDate, today: IsoDate): Promise<ExamPlanning> {
  const [block, items, unscheduled, packages, exams, subjects, events] = await Promise.all([
    loadExamBlockInfo(db),
    examCalendarItems(db, monday),
    listUnscheduledExamPackages(db, { today: () => today }),
    db.getAll('examLearningPackages'),
    db.getAll('exams'),
    db.getAll('subjects') as Promise<Subject[]>,
    db.getAll('calendarEvents'),
  ]);
  return {
    monday,
    infos: buildExamPackageInfo(packages, exams, subjects),
    events: new Map(events.filter((e) => e.packageRef?.type === 'examLearningPackage').map((e) => [e.id, e])),
    resolve: block.resolve,
    items,
    unscheduled,
    unscheduledCount: unscheduled.reduce((n, g) => n + g.items.length, 0),
    subjects,
  };
}

export function useExamPlanning(db: EigenwaertsDatabase, monday: IsoDate, revision: number, today: IsoDate): ExamPlanning {
  const [load, setLoad] = useState<ExamPlanning>(() => emptyExamPlanning(monday));
  useEffect(() => {
    let alive = true;
    loadExamPlanning(db, monday, today).then(
      (data) => alive && setLoad(data),
      () => undefined, // ohne Klassenarbeiten bleibt der Kalender voll nutzbar
    );
    return () => {
      alive = false;
    };
  }, [db, monday, revision, today]);
  // Andere Woche gewaehlt, aber noch nicht geladen: keine Hinweise der alten Woche zeigen.
  if (load.monday !== monday) return { ...load, monday, items: [] };
  return load;
}
