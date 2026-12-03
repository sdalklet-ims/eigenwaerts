// „Meine Entdeckungen“ (§20) im Tab „Ich“. Beim Öffnen wird regelbasiert und nur gelegentlich
// geprüft, ob es einen vorsichtigen Vorschlag aus den eigenen Angaben gibt (höchstens einer).
// Das Kind entscheidet: Stimmt · Anders sagen · Passt nicht · Löschen, oder schreibt selbst.

import { useCallback, useEffect, useState } from 'react';
import '../../../styles/weekbook.css';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { Sheet } from '../../calendar/ui/Sheet';
import { InsightCard, InsightsEmpty, OwnInsightForm, WeekStateNotice, type InsightCardLabels } from '../components';
import {
  INSIGHT_MESSAGES,
  INSIGHT_STATUS_LABELS,
  INSIGHT_TEXTS,
  INSIGHT_UI_TEXTS,
  WEEKBOOK_UI_TEXTS,
  type InsightList,
} from '../logic';
import { addOwnInsight, decideInsight, deleteInsight, editInsight, listInsights, refreshInsightSuggestions } from '../services';
import { insightView } from '../state/view';

const LABELS: InsightCardLabels = {
  confirm: INSIGHT_TEXTS.confirm,
  edit: INSIGHT_TEXTS.edit,
  reject: INSIGHT_TEXTS.decline,
  delete: INSIGHT_TEXTS.delete,
  editLabel: INSIGHT_UI_TEXTS.editLabel,
  cancel: INSIGHT_UI_TEXTS.cancel,
  save: INSIGHT_UI_TEXTS.save,
  askDelete: INSIGHT_UI_TEXTS.askDelete,
  deleteNo: INSIGHT_UI_TEXTS.deleteNo,
  deleteYes: INSIGHT_UI_TEXTS.deleteYes,
};

export function InsightsSheet({ onClose }: { onClose: () => void }) {
  const db = useDatabase();
  const [list, setList] = useState<InsightList | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setList(await listInsights(db));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [db]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await refreshInsightSuggestions(db).catch(() => null);
      if (alive) await reload();
    })();
    return () => {
      alive = false;
    };
  }, [db, reload]);

  const run = async (action: () => Promise<{ ok: boolean; message?: string }>, done: string) => {
    const r = await action();
    setMessage(r.ok ? done : (r.message ?? INSIGHT_MESSAGES.storage));
    await reload();
  };

  const handlers = {
    onConfirm: (id: string) => void run(() => decideInsight(db, id, 'bestaetigt'), INSIGHT_TEXTS.saved),
    onReject: (id: string) => void run(() => decideInsight(db, id, 'abgelehnt'), INSIGHT_TEXTS.declined),
    onEditText: (id: string, text: string) => void run(() => editInsight(db, id, text), INSIGHT_TEXTS.saved),
    onDelete: (id: string) => void run(() => deleteInsight(db, id), INSIGHT_TEXTS.deleted),
  };
  const addOwn = (text: string) => void run(() => addOwnInsight(db, text), INSIGHT_TEXTS.saved);

  const suggestion = list?.suggestion ? insightView(list.suggestion) : null;
  const mine = (list?.mine ?? []).map(insightView).filter((v) => v !== null);
  const empty = list !== null && !suggestion && mine.length === 0;

  return (
    <Sheet name="entdeckungen" title={`🔍 ${INSIGHT_TEXTS.title}`} onClose={onClose}>
      <div className="wbk-sheet" data-insights="" data-status={list ? 'ready' : failed ? 'error' : 'loading'}>
        {message && (
          <p className="wbk-notice" role="status" data-insight-message="">
            {message}
          </p>
        )}
        {failed ? (
          <WeekStateNotice variant="error" text={WEEKBOOK_UI_TEXTS.error} retryLabel={WEEKBOOK_UI_TEXTS.retry} onRetry={() => void reload()} />
        ) : !list ? (
          <p className="wbk-quiet">{WEEKBOOK_UI_TEXTS.loading}</p>
        ) : empty ? (
          <>
            <InsightsEmpty text={INSIGHT_TEXTS.empty} />
            <OwnInsightForm onSubmit={addOwn} label={INSIGHT_TEXTS.addOwn} placeholder={INSIGHT_TEXTS.ownPlaceholder} submitLabel={INSIGHT_UI_TEXTS.save} />
          </>
        ) : (
          <>
            <p className="wbk-quiet">{INSIGHT_TEXTS.empty}</p>
            {suggestion && (
              <section className="wbk-insights__suggestion" data-insight-suggestion="">
                <p className="wbk-sublabel">{INSIGHT_TEXTS.suggestionIntro}</p>
                <InsightCard insight={suggestion} labels={LABELS} statusLabels={INSIGHT_STATUS_LABELS} {...handlers} />
              </section>
            )}
            {mine.length > 0 && (
              <section className="wbk-insights__mine" data-insights-mine="">
                <h3 className="wbk-book__title">{INSIGHT_UI_TEXTS.mineTitle}</h3>
                {mine.map((i) => (
                  <InsightCard key={i.id} insight={i} labels={LABELS} statusLabels={INSIGHT_STATUS_LABELS} actions={['edit', 'delete']} {...handlers} />
                ))}
              </section>
            )}
            <OwnInsightForm onSubmit={addOwn} label={INSIGHT_TEXTS.addOwn} placeholder={INSIGHT_TEXTS.ownPlaceholder} submitLabel={INSIGHT_UI_TEXTS.save} />
          </>
        )}
      </div>
      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          {INSIGHT_UI_TEXTS.close}
        </button>
      </div>
    </Sheet>
  );
}
