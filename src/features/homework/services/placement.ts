// Liest, was fuer eine Kalenderpruefung an einem Tag bekannt sein muss – ueber die
// bestehende Kalender-Ladefunktion (Serien werden expandiert, Horte inklusive).

import type { HortContainer, IsoDate } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { mondayOf, type DayBounds, type PlacementItem } from '../../calendar/logic';
import { loadDayBounds, loadWeekData } from '../../calendar/state/persistence';
import { buildWeekView, placementItems } from '../../calendar/state/weekData';

export interface PlacementContext {
  existing: PlacementItem[];
  horts: HortContainer[];
  bounds: DayBounds;
}

export async function loadPlacementContext(db: EigenwaertsDatabase, date: IsoDate): Promise<PlacementContext> {
  const monday = mondayOf(date) ?? date;
  const [data, bounds] = await Promise.all([loadWeekData(db, monday), loadDayBounds(db)]);
  const view = buildWeekView(data);
  return { existing: placementItems(view), horts: view.horts, bounds };
}
