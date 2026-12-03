// Geplante und angegebene Lernorte eines Zeitraums (fuer den Wochenrueckblick, Phase 7).
// Horte inklusive Serien-Vorkommen (ueber loadWeekData/buildWeekView). Nichts wird erfunden:
// angegebene Lernorte stammen nur aus Tagesreflexionen mit Antwort.

import type { CalendarEvent, HortContainer, IsoDate } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { addDays } from '../../../utils/dates';
import { mondayOf } from '../../calendar/logic';
import { loadWeekData } from '../../calendar/state/persistence';
import { buildWeekView } from '../../calendar/state/weekData';
import { collectLearningLocations, type LearningLocations } from '../logic';
import { listDailyReflections } from './reflection';

export async function loadLearningLocations(db: EigenwaertsDatabase, range: { from: IsoDate; to: IsoDate }): Promise<LearningLocations> {
  const events: CalendarEvent[] = [];
  const horts: HortContainer[] = [];
  let monday = mondayOf(range.from);
  // Hoechstens ein Jahr Wochen lesen (Schutz gegen versehentlich riesige Zeitraeume).
  for (let i = 0; monday && monday <= range.to && i < 53; i++) {
    const view = buildWeekView(await loadWeekData(db, monday));
    events.push(...view.events.filter((e) => e.packageRef !== null));
    horts.push(...view.horts);
    monday = addDays(monday, 7);
  }
  const reflections = await listDailyReflections(db, range);
  return collectLearningLocations({ events, horts, reflections }, range.from, range.to);
}
