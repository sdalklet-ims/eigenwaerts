// Injektionspunkte fuer Zeit und IDs, damit die Kernlogik deterministisch bleibt.

import type { Id, IsoDateTime } from '../../../types';

/** Liefert den aktuellen Zeitstempel (in der App: () => new Date().toISOString()). */
export type Clock = () => IsoDateTime;

/** Erzeugt eine neue ID mit Praefix (in der App z.B. newId aus utils/ids). */
export type IdFactory = (prefix: string) => Id;
