// React-Anbindung fuer „Heute“: laedt die Tagesansicht (loadDayView) und die Paket-Infos, die
// die vorhandenen Paket-Sheets brauchen. Neu geladen wird bei anderem Tag, neuem „Jetzt“
// (Minute), jeder Aenderung des gemeinsamen Kalender-Controllers (revision) und nach eigenen
// Speicherungen (reload, z. B. Reflexion oder „Nicht jetzt“). Alte Daten bleiben bis dahin stehen.

import { useCallback, useEffect, useState } from 'react';
import type { CalendarEvent, Id, IsoDate, Subject } from '../../types';
import type { EigenwaertsDatabase } from '../../storage';
import { buildPackageInfo, type PackageInfo } from '../homework/state/view';
import { buildExamPackageInfo, type ExamPackageInfo } from '../exams/state/view';
import { momentOf, type DayMoment } from './logic';
import { loadDayView, type LoadedDay } from './services';

export interface DayData {
  day: LoadedDay;
  /** Hausaufgabenpakete (alle Wochen) fuer PackageSheet. */
  hw: Map<Id, PackageInfo>;
  /** Lernpakete (alle Arbeiten) fuer ExamPackageSheet. */
  ex: Map<Id, ExamPackageInfo>;
  events: Map<Id, CalendarEvent>;
}

export async function loadDayData(db: EigenwaertsDatabase, date: IsoDate, now: DayMoment): Promise<DayData> {
  const [day, packages, assignments, examPackages, exams, subjects, events] = await Promise.all([
    loadDayView(db, date, { now }),
    db.getAll('assignmentPackages'),
    db.getAll('assignments'),
    db.getAll('examLearningPackages'),
    db.getAll('exams'),
    db.getAll('subjects') as Promise<Subject[]>,
    db.getAll('calendarEvents'),
  ]);
  return {
    day,
    hw: buildPackageInfo(packages, assignments, subjects),
    ex: buildExamPackageInfo(examPackages, exams, subjects),
    events: new Map(events.map((e) => [e.id, e])),
  };
}

export type DayLoad = { status: 'loading' | 'ready' | 'error'; data: DayData | null };

/** Laufendes „Jetzt“ (lokal, minutengenau). Aktualisiert sich jede Minute und beim Zurueckkehren. */
export function useNow(intervalMs = 30_000): DayMoment {
  const [now, setNow] = useState<DayMoment>(() => momentOf(new Date()));
  useEffect(() => {
    const update = () =>
      setNow((prev) => {
        const next = momentOf(new Date());
        return next.date === prev.date && next.time === prev.time ? prev : next;
      });
    const timer = window.setInterval(update, intervalMs);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [intervalMs]);
  return now;
}

export function useDay(db: EigenwaertsDatabase, date: IsoDate, now: DayMoment, revision: number): DayLoad & { reload: () => void } {
  const [load, setLoad] = useState<DayLoad>({ status: 'loading', data: null });
  const [local, setLocal] = useState(0);
  const reload = useCallback(() => setLocal((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    loadDayData(db, date, now).then(
      (data) => alive && setLoad({ status: 'ready', data }),
      () => alive && setLoad((l) => ({ ...l, status: 'error' })),
    );
    return () => {
      alive = false;
    };
    // now als Werte (date/time), damit ein neues, gleiches Objekt nicht neu laedt.
  }, [db, date, now.date, now.time, revision, local]);
  // Anderer Tag gewaehlt, aber noch nicht geladen: nichts Altes dem neuen Tag zuordnen.
  if (load.data && load.data.day.date !== date) return { status: 'loading', data: null, reload };
  return { ...load, reload };
}
