// Wochenreflexionen in IndexedDB (§18) und die Ideen der Vorwoche fuer die Wochenplanung.
// Gleiches Muster wie saveDailyReflection: jede Antwort sofort speicherbar, ohne jede
// Antwort wird nichts angelegt, nur der Reflexionsdatensatz wird geschrieben.

import type { WeekId, WeeklyReflection } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import {
  WEEKLY_REFLECTION_MESSAGES,
  hasAnyWeeklyAnswer,
  mergeWeeklyReflection,
  planningIdeasFrom,
  previousWeekId,
  weeklyReflectionId,
  type PlanningIdeas,
  type WeeklyReflectionFieldError,
  type WeeklyReflectionPatch,
} from '../logic';

/** Bevorzugt den Datensatz mit der festen ID, sonst den zuletzt geaenderten der Woche (Altbestand). */
function pickForWeek(list: readonly WeeklyReflection[], weekId: WeekId): WeeklyReflection | undefined {
  return list.find((r) => r.id === weeklyReflectionId(weekId)) ?? [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function getWeeklyReflection(db: EigenwaertsDatabase, weekId: WeekId): Promise<WeeklyReflection | null> {
  return pickForWeek(await db.getAllFromIndex('weeklyReflections', 'byWeek', weekId), weekId) ?? null;
}

/** Alle Wochenreflexionen, eine je Woche, neueste Woche zuerst. */
export async function listWeeklyReflections(db: EigenwaertsDatabase): Promise<WeeklyReflection[]> {
  const byWeek = new Map<WeekId, WeeklyReflection[]>();
  for (const r of await db.getAll('weeklyReflections')) byWeek.set(r.weekId, [...(byWeek.get(r.weekId) ?? []), r]);
  return [...byWeek.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([weekId, list]) => pickForWeek(list, weekId))
    .filter((r): r is WeeklyReflection => r !== undefined);
}

export type SaveWeeklyReflectionResult =
  | { ok: true; saved: boolean; reflection: WeeklyReflection | null }
  | { ok: false; errors: WeeklyReflectionFieldError[]; message: string };

/**
 * Reflexion einer Woche anlegen bzw. ergaenzen (eine je Woche, idempotent), fuer laufende und
 * vergangene Wochen. Ohne jede Antwort wird nichts angelegt (saved: false).
 */
export async function saveWeeklyReflection(
  db: EigenwaertsDatabase,
  weekId: WeekId,
  patch: WeeklyReflectionPatch,
  options: ServiceOptions = {},
): Promise<SaveWeeklyReflectionResult> {
  const { clock, today } = resolveContext(options);
  const tx = db.transaction('weeklyReflections', 'readwrite');
  const existing = pickForWeek(await tx.store.index('byWeek').getAll(weekId), weekId);
  const merged = mergeWeeklyReflection(existing, weekId, patch, today(), clock());
  let result: SaveWeeklyReflectionResult;
  if (!merged.ok) {
    result = { ok: false, errors: merged.errors, message: merged.errors[0]?.message ?? WEEKLY_REFLECTION_MESSAGES.fallback };
  } else if (!existing && !hasAnyWeeklyAnswer(merged.reflection)) {
    result = { ok: true, saved: false, reflection: null };
  } else {
    if (merged.changed) await tx.store.put(merged.reflection);
    result = { ok: true, saved: merged.changed, reflection: merged.reflection };
  }
  await tx.done;
  return result;
}

/**
 * Ideen, die das Kind in der Vorwoche fuer „nächste Woche“ ausgewaehlt hat – zum Anzeigen bei
 * der Wochenplanung von weekId. null, wenn es keine gibt oder das Kind sie nicht wieder sehen
 * moechte. Liest nur; es wird nichts automatisch geplant.
 */
export async function loadPlanningIdeas(db: EigenwaertsDatabase, weekId: WeekId): Promise<PlanningIdeas | null> {
  const prev = previousWeekId(weekId);
  return prev ? planningIdeasFrom(await getWeeklyReflection(db, prev)) : null;
}

/** „Nicht mehr zeigen“ fuer die Ideen einer Woche (setzt showInPlanning: false). */
export async function hidePlanningIdeas(db: EigenwaertsDatabase, fromWeekId: WeekId, options: ServiceOptions = {}): Promise<SaveWeeklyReflectionResult> {
  return saveWeeklyReflection(db, fromWeekId, { showInPlanning: false }, options);
}
