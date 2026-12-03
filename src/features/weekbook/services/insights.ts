// „Meine Entdeckungen“ in IndexedDB (§20). Vorschlaege entstehen nur ueber
// refreshInsightSuggestions (regelbasiert, gelegentlich, hoechstens einer offen); alles andere
// entscheidet das Kind: bestaetigen, aendern, ablehnen, loeschen, selbst aufschreiben.
// Der Merkzettel je Regel (AppSettings.insightRuleMemos, nur Regel-ID und Zeitpunkte) sorgt
// dafuer, dass abgelehnte oder geloeschte Regeln nicht sofort wieder vorgeschlagen werden.

import { APP_SETTINGS_ID, type Id, type PersonalInsight } from '../../../types';
import type { EigenwaertsDatabase } from '../../../storage';
import { resolveContext, type ServiceOptions } from '../../homework/services/context';
import { withSettingsDefaults } from '../../profile/logic/settings';
import {
  INSIGHT_MESSAGES,
  applyInsightDecision,
  applyInsightEdit,
  buildInsightList,
  createOwnInsight,
  createSuggestedInsight,
  generateInsightSuggestions,
  updateRuleMemo,
  type InsightDecision,
  type InsightList,
} from '../logic';

export type InsightResult = { ok: true; insight: PersonalInsight } | { ok: false; message: string };

/** Offener Vorschlag und eigene Entdeckungen (abgelehnte erscheinen nie). */
export async function listInsights(db: EigenwaertsDatabase): Promise<InsightList> {
  return buildInsightList(await db.getAll('insights'));
}

/**
 * Prueft die Regeln und legt hoechstens einen neuen Vorschlag an (gelegentlich, nur mit
 * genug eigenen Angaben). Gibt den neuen Vorschlag zurueck oder null. Aendert sonst nichts.
 */
export async function refreshInsightSuggestions(db: EigenwaertsDatabase, options: ServiceOptions = {}): Promise<PersonalInsight | null> {
  const { clock, makeId, today } = resolveContext(options);
  const now = clock();
  const [dailyReflections, examReflections, weeklyReflections] = await Promise.all([
    db.getAll('dailyReflections'),
    db.getAll('examReflections'),
    db.getAll('weeklyReflections'),
  ]);
  const tx = db.transaction(['insights', 'settings'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined); // Fehler wird unten ausgewertet
  try {
    const insights = await tx.objectStore('insights').getAll();
    const stored = await tx.objectStore('settings').get(APP_SETTINGS_ID);
    const settings = withSettingsDefaults(stored, now);
    const [suggestion] = generateInsightSuggestions({
      dailyReflections,
      examReflections,
      weeklyReflections,
      insights,
      memos: settings.insightRuleMemos ?? [],
      now,
      today: today(),
    });
    let created: PersonalInsight | null = null;
    if (suggestion) {
      created = createSuggestedInsight(suggestion, makeId('entdeckung'), now);
      // add statt put: eine vorhandene Entdeckung wird nie ueberschrieben.
      await tx.objectStore('insights').add(created);
      await tx.objectStore('settings').put({
        ...settings,
        insightRuleMemos: updateRuleMemo(settings.insightRuleMemos ?? [], suggestion.ruleId, { suggestedAt: now }),
        updatedAt: now,
      });
    }
    await done;
    return created;
  } catch {
    try {
      tx.abort();
    } catch {
      // bereits beendet
    }
    // Ein Vorschlag ist nie dringend: lieber keiner als ein halber.
    return null;
  }
}

async function change(
  db: EigenwaertsDatabase,
  id: Id,
  options: ServiceOptions,
  apply: (insight: PersonalInsight, now: string) => ReturnType<typeof applyInsightDecision>,
  closesRule: boolean,
): Promise<InsightResult> {
  const now = resolveContext(options).clock();
  const tx = db.transaction(['insights', 'settings'], 'readwrite');
  const current = await tx.objectStore('insights').get(id);
  let result: InsightResult;
  if (!current) {
    result = { ok: false, message: INSIGHT_MESSAGES.notFound };
  } else {
    const r = apply(current, now);
    if (!r.ok) result = r;
    else {
      if (r.changed) {
        await tx.objectStore('insights').put(r.insight);
        if (closesRule && r.insight.ruleId !== null) {
          const settings = withSettingsDefaults(await tx.objectStore('settings').get(APP_SETTINGS_ID), now);
          await tx.objectStore('settings').put({
            ...settings,
            insightRuleMemos: updateRuleMemo(settings.insightRuleMemos ?? [], r.insight.ruleId, { closedAt: now }),
            updatedAt: now,
          });
        }
      }
      result = { ok: true, insight: r.insight };
    }
  }
  await tx.done;
  return result;
}

/** Vorschlag bestaetigen oder ablehnen. Abgelehnte Regeln pausieren (siehe INSIGHT_RULE_PAUSE_DAYS). */
export async function decideInsight(db: EigenwaertsDatabase, id: Id, decision: InsightDecision, options: ServiceOptions = {}): Promise<InsightResult> {
  return change(db, id, options, (i, now) => applyInsightDecision(i, decision, now), decision === 'abgelehnt');
}

/** Eigener Text fuer einen Vorschlag oder eine Entdeckung (gilt als angenommen). */
export async function editInsight(db: EigenwaertsDatabase, id: Id, text: string, options: ServiceOptions = {}): Promise<InsightResult> {
  return change(db, id, options, (i, now) => applyInsightEdit(i, text, now), false);
}

/**
 * Entdeckung loeschen: der Datensatz verschwindet vollstaendig. Bei Regel-Entdeckungen merkt
 * sich nur der Merkzettel (ohne Text) Regel und Zeitpunkt, damit sie nicht sofort wiederkommt.
 */
export async function deleteInsight(db: EigenwaertsDatabase, id: Id, options: ServiceOptions = {}): Promise<{ ok: true; deleted: boolean }> {
  const now = resolveContext(options).clock();
  const tx = db.transaction(['insights', 'settings'], 'readwrite');
  const current = await tx.objectStore('insights').get(id);
  if (current) {
    await tx.objectStore('insights').delete(id);
    if (current.ruleId !== null) {
      const settings = withSettingsDefaults(await tx.objectStore('settings').get(APP_SETTINGS_ID), now);
      await tx.objectStore('settings').put({
        ...settings,
        insightRuleMemos: updateRuleMemo(settings.insightRuleMemos ?? [], current.ruleId, { closedAt: now }),
        updatedAt: now,
      });
    }
  }
  await tx.done;
  return { ok: true, deleted: current !== undefined };
}

/** Eigene Entdeckung aufschreiben (source 'selbst', gilt als bestaetigt). */
export async function addOwnInsight(db: EigenwaertsDatabase, text: string, options: ServiceOptions = {}): Promise<InsightResult> {
  const { clock, makeId } = resolveContext(options);
  const r = createOwnInsight(text, makeId('entdeckung'), clock());
  if (!r.ok) return r;
  try {
    await db.add('insights', r.insight);
  } catch {
    return { ok: false, message: INSIGHT_MESSAGES.storage };
  }
  return { ok: true, insight: r.insight };
}
