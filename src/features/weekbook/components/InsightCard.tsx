import { useId, useState } from 'react';
import '../../../styles/weekbook.css';
import type { InsightStatus, InsightView } from './types';

export const INSIGHT_STATUS_TEXT: Readonly<Record<InsightStatus, { symbol: string; label: string }>> = {
  vorgeschlagen: { symbol: '💭', label: 'Vorgeschlagen' },
  bestaetigt: { symbol: '✓', label: 'Bestätigt' },
  geaendert: { symbol: '✎', label: 'Geändert' },
};

/** Beschriftungen der Karte (alle optional, Standard wie bisher). */
export interface InsightCardLabels {
  confirm: string;
  edit: string;
  reject: string;
  delete: string;
  editLabel: string;
  cancel: string;
  save: string;
  askDelete: string;
  deleteNo: string;
  deleteYes: string;
}

export const INSIGHT_CARD_LABELS: InsightCardLabels = {
  confirm: 'Stimmt',
  edit: 'Ändern',
  reject: 'Passt nicht',
  delete: 'Löschen',
  editLabel: 'Entdeckung ändern',
  cancel: 'Abbrechen',
  save: 'Speichern',
  askDelete: 'Wirklich löschen?',
  deleteNo: 'Nein',
  deleteYes: 'Ja, löschen',
};

export type InsightCardAction = 'confirm' | 'edit' | 'reject' | 'delete';

export interface InsightCardProps {
  insight: InsightView;
  /** „Stimmt“. */
  onConfirm: (id: string) => void;
  /** „Ändern“ mit dem neuen Text, nur mit nicht leerem Text. */
  onEditText: (id: string, text: string) => void;
  /** „Passt nicht“. */
  onReject: (id: string) => void;
  /** „Löschen“, erst nach einer Rückfrage. */
  onDelete: (id: string) => void;
  /** Welche Knöpfe es gibt (Standard: alle vier). */
  actions?: readonly InsightCardAction[];
  labels?: Partial<InsightCardLabels>;
  /** Eigene Beschriftung der Status-Marke. */
  statusLabels?: Partial<Record<InsightStatus, string>>;
}

/**
 * Eine Entdeckung. Vorsichtige Formulierung, kein Zwang: das Kind kann bestätigen,
 * ändern, ablehnen oder löschen. Das Löschen braucht eine zweite Bestätigung.
 */
const ALL_ACTIONS: readonly InsightCardAction[] = ['confirm', 'edit', 'reject', 'delete'];

export function InsightCard({
  insight,
  onConfirm,
  onEditText,
  onReject,
  onDelete,
  actions = ALL_ACTIONS,
  labels: labelOverrides,
  statusLabels,
}: InsightCardProps) {
  const labels = { ...INSIGHT_CARD_LABELS, ...labelOverrides };
  const has = (a: InsightCardAction) => actions.includes(a);
  const headingId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(insight.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status = INSIGHT_STATUS_TEXT[insight.status];
  const trimmed = draft.trim();

  const startEdit = () => {
    setDraft(insight.text);
    setConfirmDelete(false);
    setEditing(true);
  };

  const save = () => {
    if (trimmed === '') return;
    onEditText(insight.id, trimmed);
    setEditing(false);
  };

  return (
    <article className="wbk-insight" aria-labelledby={headingId} data-insight={insight.id}>
      <p className={`wbk-insight-tag wbk-insight-tag--${insight.status}`}>
        <span aria-hidden="true">{status.symbol}</span> {statusLabels?.[insight.status] ?? status.label}
      </p>

      {editing ? (
        <div className="wbk-insight__edit">
          <label className="wbk-insight__edit-label" htmlFor={`${headingId}-edit`}>{labels.editLabel}</label>
          <textarea
            id={`${headingId}-edit`}
            className="wbk-insight__textarea"
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="wbk-insight__actions">
            <button type="button" className="wbk-btn wbk-btn--quiet" data-action="insight-cancel" onClick={() => setEditing(false)}>
              {labels.cancel}
            </button>
            <button type="button" className="wbk-btn wbk-btn--primary" data-action="insight-save" onClick={save} disabled={trimmed === ''}>
              {labels.save}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p id={headingId} className="wbk-insight__text">{insight.text}</p>
          {confirmDelete ? (
            <div className="wbk-insight__actions" role="group" aria-label={labels.askDelete}>
              <p className="wbk-insight__ask">{labels.askDelete}</p>
              <button type="button" className="wbk-btn wbk-btn--quiet" data-action="insight-delete-no" onClick={() => setConfirmDelete(false)}>
                {labels.deleteNo}
              </button>
              <button type="button" className="wbk-btn wbk-btn--danger" data-action="insight-delete-yes" onClick={() => onDelete(insight.id)}>
                {labels.deleteYes}
              </button>
            </div>
          ) : (
            <div className="wbk-insight__actions">
              {has('confirm') ? (
                <button type="button" className="wbk-btn" data-action="insight-confirm" onClick={() => onConfirm(insight.id)}>
                  {labels.confirm}
                </button>
              ) : null}
              {has('edit') ? (
                <button type="button" className="wbk-btn" data-action="insight-edit" onClick={startEdit}>
                  {labels.edit}
                </button>
              ) : null}
              {has('reject') ? (
                <button type="button" className="wbk-btn" data-action="insight-reject" onClick={() => onReject(insight.id)}>
                  {labels.reject}
                </button>
              ) : null}
              {has('delete') ? (
                <button type="button" className="wbk-btn wbk-btn--quiet" data-action="insight-delete" onClick={() => setConfirmDelete(true)}>
                  {labels.delete}
                </button>
              ) : null}
            </div>
          )}
        </>
      )}
    </article>
  );
}
