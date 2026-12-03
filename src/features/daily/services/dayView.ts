// „Heute“ laden: Tagesansicht, Fortschritt, noch offene Aufgaben, Reflexion und Angebot.
// „Jetzt“ wird uebergeben (opts.now), es gibt keine versteckte Uhr. Liest nur.

import type { CalendarEvent, DailyReflection, IsoDate, WeekId } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { mondayOf } from '../../calendar/logic';
import { loadWeekData } from '../../calendar/state/persistence';
import { buildWeekView } from '../../calendar/state/weekData';
import { loadWeekProgress } from '../../homework/services';
import {
  buildDayView,
  collectOpenItems,
  comparePlannedActual,
  computeDayProgress,
  dailyQuestionsFor,
  isReflectionOffered,
  weekProgressLines,
  type DailyQuestionId,
  type DayMoment,
  type DayProgress,
  type DayView,
  type ItemSources,
  type OpenItemsResult,
  type PlannedActual,
  type ProgressLine,
  type ReflectionOffer,
} from '../logic';
import { getDailyReflection } from './reflection';

export interface DayServiceOptions {
  /** Jetzt (lokales Datum + Uhrzeit). Pflicht: keine versteckte Uhr. */
  now: DayMoment;
}

/** Alle Paket-Daten beider Arten (klein; ein Lesezugriff je Store). */
export async function loadItemSources(db: EigenwaertsDatabase): Promise<ItemSources & { events: CalendarEvent[] }> {
  const [assignmentPackages, assignments, examPackages, exams, subjects, events] = await Promise.all([
    db.getAll('assignmentPackages'),
    db.getAll('assignments'),
    db.getAll('examLearningPackages'),
    db.getAll('exams'),
    db.getAll('subjects'),
    db.getAll('calendarEvents'),
  ]);
  return { assignmentPackages, assignments, examPackages, exams, subjects, events };
}

export interface LoadedDay extends DayView {
  /** Fortschritt der Pakete dieses Tages (nur Zahlen). */
  progress: DayProgress;
  /** „Noch offene Aufgaben“ bezogen auf now (unabhaengig vom angezeigten Tag). */
  open: OpenItemsResult;
  /** Reflexion dieses Tages oder null. */
  reflection: DailyReflection | null;
  /** Dezentes Angebot zur Reflexion (nie erzwungen). */
  offer: ReflectionOffer;
  /** Fragen dieses Tages in Reihenfolge (Lernort nur gelegentlich). */
  questions: DailyQuestionId[];
  /** Geplant vs. angegeben, neutral. */
  plannedActual: PlannedActual;
}

/** Tagesansicht fuer date. Ein leerer Tag (z. B. Wochenende) ist gueltig. */
export async function loadDayView(db: EigenwaertsDatabase, date: IsoDate, opts: DayServiceOptions): Promise<LoadedDay> {
  const monday = mondayOf(date) ?? date;
  const repos = createRepositories(db);
  const [weekData, sources, dayExams, reflection, settings, earlier] = await Promise.all([
    loadWeekData(db, monday),
    loadItemSources(db),
    db.getAllFromIndex('exams', 'byDate', IDBKeyRange.only(date)),
    getDailyReflection(db, date),
    repos.settings.get(),
    repos.dailyReflections.listByDateRange('0000-01-01', date),
  ]);
  const view = buildDayView({ date, now: opts.now, week: buildWeekView(weekData), exams: dayExams, sources });
  return {
    ...view,
    progress: computeDayProgress(view.packages),
    open: collectOpenItems(sources, opts.now),
    reflection,
    offer: isReflectionOffered(view, opts.now, { reflection, dismissedOn: settings?.dailyReflectionDismissedOn ?? null }),
    questions: dailyQuestionsFor(date, earlier),
    plannedActual: comparePlannedActual(view, reflection),
  };
}

/** „Noch offene Aufgaben“ (liest nur; verschiebt, plant oder loescht nie etwas). */
export async function listOpenItems(db: EigenwaertsDatabase, now: DayMoment): Promise<OpenItemsResult> {
  return collectOpenItems(await loadItemSources(db), now);
}

/** Sachliche Wochenzeilen (Pflicht, je Fach, freiwillig getrennt). */
export async function loadWeekProgressLines(db: EigenwaertsDatabase, weekId: WeekId): Promise<ProgressLine[]> {
  return weekProgressLines(await loadWeekProgress(db, weekId));
}
