// Gemeinsame Injektionspunkte der Dienste (Uhr, IDs, heutiges Datum) mit App-Standards.

import type { IsoDate } from '../../../types';
import { newId } from '../../../utils/ids';
import type { Clock, IdFactory } from '../../calendar/logic';

export interface ServiceOptions {
  clock?: Clock;
  makeId?: IdFactory;
  /** Heutiges Datum (lokal) als JJJJ-MM-TT. */
  today?: () => IsoDate;
}

export interface ResolvedContext {
  clock: Clock;
  makeId: IdFactory;
  today: () => IsoDate;
}

function localToday(): IsoDate {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function resolveContext(options: ServiceOptions = {}): ResolvedContext {
  return {
    clock: options.clock ?? (() => new Date().toISOString()),
    makeId: options.makeId ?? newId,
    today: options.today ?? localToday,
  };
}
