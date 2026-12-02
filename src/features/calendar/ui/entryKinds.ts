// Auswahl der Arten im Anlegen-Dialog (Symbol + Beschriftung).
// „Hobby“ ist keine eigene EventKind: es wird als 'sonstiges' mit Kollisionsklasse
// 'exklusiv' gespeichert (fester Termin wie Musikschule), Symbol 🎨.

import type { CollisionClass, EventKind } from '../../../types';
import { HOBBY_SYMBOL, KIND_SYMBOL } from '../components/kinds';

export interface KindOption {
  key: string;
  label: string;
  kind: EventKind;
  collisionClass?: CollisionClass;
  symbol: string;
  /** Vorgabe fuer die Dauer neuer Eintraege in Minuten. */
  defaultMinutes: number;
}

export const KIND_OPTIONS: readonly KindOption[] = [
  { key: 'schule', label: 'Schule', kind: 'schule', symbol: KIND_SYMBOL.schule, defaultMinutes: 60 },
  { key: 'hort', label: 'Hort', kind: 'hort', symbol: KIND_SYMBOL.hort, defaultMinutes: 120 },
  { key: 'sport', label: 'Sport', kind: 'sport', symbol: KIND_SYMBOL.sport, defaultMinutes: 60 },
  { key: 'tanzen', label: 'Tanzen', kind: 'tanzen', symbol: KIND_SYMBOL.tanzen, defaultMinutes: 60 },
  { key: 'hobby', label: 'Hobby', kind: 'sonstiges', collisionClass: 'exklusiv', symbol: HOBBY_SYMBOL, defaultMinutes: 60 },
  { key: 'spielen', label: 'Spielen', kind: 'spielen', symbol: KIND_SYMBOL.spielen, defaultMinutes: 60 },
  { key: 'freizeit', label: 'Freizeit', kind: 'freizeit', symbol: KIND_SYMBOL.freizeit, defaultMinutes: 60 },
  { key: 'sonstiges', label: 'Sonstiges', kind: 'sonstiges', symbol: KIND_SYMBOL.sonstiges, defaultMinutes: 60 },
  { key: 'lernen', label: 'Lernzeit', kind: 'lernen', symbol: KIND_SYMBOL.lernen, defaultMinutes: 30 },
];

export function isTaskKind(kind: EventKind): boolean {
  return kind === 'aufgabe' || kind === 'lernen';
}
