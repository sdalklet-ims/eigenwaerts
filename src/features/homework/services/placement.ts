// Liest, was fuer eine Kalenderpruefung an einem Tag bekannt sein muss – ueber die
// bestehende Kalender-Ladefunktion (Serien werden expandiert, Horte inklusive).
// Phase 5: existing enthaelt auch die Zeitmarken der Klassenarbeiten (loadWeekData liest sie
// wie loadExamMarks), damit kein Paket den Beginn einer Arbeit ueberdeckt.

import type { HortContainer, IsoDate } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { mondayOf, type DayBounds, type PlacementItem } from '../../calendar/logic';
import { loadDayBounds, loadWeekData } from '../../calendar/state/persistence';
import { buildWeekView, packagePlacementItems } from '../../calendar/state/weekData';

export interface PlacementContext {
  existing: PlacementItem[];
  horts: HortContainer[];
  bounds: DayBounds;
}

export async function loadPlacementContext(db: EigenwaertsDatabase, date: IsoDate): Promise<PlacementContext> {
  const monday = mondayOf(date) ?? date;
  const [data, bounds] = await Promise.all([loadWeekData(db, monday), loadDayBounds(db)]);
  const view = buildWeekView(data);
  return { existing: packagePlacementItems(view), horts: view.horts, bounds };
}
