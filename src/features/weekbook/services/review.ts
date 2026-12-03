// Wochenrueckblick laden (§18): fuer jede Woche, auch laufende und vergangene. Liest nur.

import type { WeekId } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { buildWeekReview, type WeekReview } from '../logic';
import { loadWeekReviewInput } from './weekData';

/** Sachlicher Rueckblick einer Woche; null bei ungueltiger WeekId. */
export async function loadWeekReview(db: EigenwaertsDatabase, weekId: WeekId, options: ServiceOptions = {}): Promise<WeekReview | null> {
  const input = await loadWeekReviewInput(db, weekId, resolveContext(options).today());
  return input ? buildWeekReview(input) : null;
}
