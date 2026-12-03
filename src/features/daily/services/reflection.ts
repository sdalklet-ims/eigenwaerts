// Tagesreflexionen in IndexedDB und das „Nicht jetzt“ des Angebots.
//
// Entscheidung: „Nicht jetzt“ wird als Datum in AppSettings.dailyReflectionDismissedOn
// gemerkt (additiv, optional). Am Reflexionsdatensatz ginge es nicht, weil eine Reflexion
// ohne Antwort nie angelegt wird.

import { APP_SETTINGS_ID, type AppSettings, type DailyReflection, type IsoDate } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services';
import { withSettingsDefaults } from '../../profile/logic/settings';
import {
  dailyReflectionId,
  hasAnyDailyAnswer,
  mergeDailyReflection,
  type DailyReflectionFieldError,
  type DailyReflectionPatch,
} from '../logic';

/** Bevorzugt den Datensatz mit der festen ID, sonst den zuletzt geaenderten des Tages (Altbestand). */
function pickForDate(list: readonly DailyReflection[], date: IsoDate): DailyReflection | undefined {
  return list.find((r) => r.id === dailyReflectionId(date)) ?? [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function getDailyReflection(db: EigenwaertsDatabase, date: IsoDate): Promise<DailyReflection | null> {
  const list = await db.getAllFromIndex('dailyReflections', 'byDate', IDBKeyRange.only(date));
  return pickForDate(list, date) ?? null;
}

/** Reflexionen im Zeitraum (einschliesslich), eine je Tag, aufsteigend nach Datum. */
export async function listDailyReflections(db: EigenwaertsDatabase, range: { from: IsoDate; to: IsoDate }): Promise<DailyReflection[]> {
  if (range.from > range.to) return [];
  const all = await createRepositories(db).dailyReflections.listByDateRange(range.from, range.to);
  const byDate = new Map<IsoDate, DailyReflection[]>();
  for (const r of all) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => pickForDate(list, date))
    .filter((r): r is DailyReflection => r !== undefined);
}

export type SaveDailyReflectionResult =
  | { ok: true; saved: boolean; reflection: DailyReflection | null }
  | { ok: false; errors: DailyReflectionFieldError[]; message: string };

/**
 * Reflexion eines Tages anlegen bzw. ergaenzen (eine je Tag, idempotent). Unabhaengig vom
 * Stand der Pakete. Ohne jede Antwort wird nichts angelegt (saved: false). Aendert nie etwas
 * anderes als den Reflexionsdatensatz.
 */
export async function saveDailyReflection(
  db: EigenwaertsDatabase,
  date: IsoDate,
  patch: DailyReflectionPatch,
  options: ServiceOptions = {},
): Promise<SaveDailyReflectionResult> {
  const { clock, today } = resolveContext(options);
  const tx = db.transaction('dailyReflections', 'readwrite');
  const existing = pickForDate(await tx.store.index('byDate').getAll(IDBKeyRange.only(date)), date);
  const merged = mergeDailyReflection(existing, date, patch, today(), clock());
  let result: SaveDailyReflectionResult;
  if (!merged.ok) {
    result = { ok: false, errors: merged.errors, message: merged.errors[0]?.message ?? 'Bitte prüf die Antworten noch einmal.' };
  } else if (!existing && !hasAnyDailyAnswer(merged.reflection)) {
    result = { ok: true, saved: false, reflection: null };
  } else {
    if (merged.changed) await tx.store.put(merged.reflection);
    result = { ok: true, saved: merged.changed, reflection: merged.reflection };
  }
  await tx.done;
  return result;
}

/** „Nicht jetzt“: Angebot fuer diesen Tag nicht mehr zeigen (manuell bleibt es moeglich). */
export async function dismissReflectionOffer(db: EigenwaertsDatabase, date: IsoDate, options: ServiceOptions = {}): Promise<AppSettings> {
  const { clock } = resolveContext(options);
  const now = clock();
  const tx = db.transaction('settings', 'readwrite');
  const stored = await tx.store.get(APP_SETTINGS_ID);
  const current = withSettingsDefaults(stored, now);
  const next: AppSettings = current.dailyReflectionDismissedOn === date ? current : { ...current, dailyReflectionDismissedOn: date, updatedAt: now };
  if (next !== current || !stored) await tx.store.put(next);
  await tx.done;
  return next;
}

/** Tag, an dem das Angebot zuletzt zurueckgestellt wurde (null = nie). */
export async function getReflectionDismissedOn(db: EigenwaertsDatabase): Promise<IsoDate | null> {
  return (await createRepositories(db).settings.get())?.dailyReflectionDismissedOn ?? null;
}
