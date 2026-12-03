import { useId, useState } from 'react';
import '../../../styles/weekbook.css';
import type { InsightStatus, InsightView } from './types';

export const INSIGHT_STATUS_TEXT: Readonly<Record<InsightStatus, { symbol: string; label: string }>> = {
  vorgeschlagen: { symbol: '💭', label: 'Vorgeschlagen' },
  bestaetigt: { symbol: '✓', label: 'Bestätigt' },
  geaendert: { symbol: '✎', label: 'Geändert' },
};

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
}

/**
 * Eine Entdeckung. Vorsichtige Formulierung, kein Zwang: das Kind kann bestätigen,
 * ändern, ablehnen oder löschen. Das Löschen braucht eine zweite Bestätigung.
 */
export function InsightCard({ insight, onConfirm, onEditText, onReject, onDelete }: InsightCardProps) {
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
        <span aria-hidden="true">{status.symbol}</span> {status.label}
      </p>

      {editing ? (
        <div className="wbk-insight__edit">
          <label className="wbk-insight__edit-label" htmlFor={`${headingId}-edit`}>Entdeckung ändern</label>
          <textarea
            id={`${headingId}-edit`}
            className="wbk-insight__textarea"
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="wbk-insight__actions">
            <button type="button" className="wbk-btn wbk-btn--quiet" onClick={() => setEditing(false)}>
              Abbrechen
            </button>
            <button type="button" className="wbk-btn wbk-btn--primary" onClick={save} disabled={trimmed === ''}>
              Speichern
            </button>
          </div>
        </div>
      ) : (
        <>
          <p id={headingId} className="wbk-insight__text">{insight.text}</p>
          {confirmDelete ? (
            <div className="wbk-insight__actions" role="group" aria-label="Wirklich löschen?">
              <p className="wbk-insight__ask">Wirklich löschen?</p>
              <button type="button" className="wbk-btn wbk-btn--quiet" onClick={() => setConfirmDelete(false)}>
                Nein
              </button>
              <button type="button" className="wbk-btn wbk-btn--danger" onClick={() => onDelete(insight.id)}>
                Ja, löschen
              </button>
            </div>
          ) : (
            <div className="wbk-insight__actions">
              <button type="button" className="wbk-btn" onClick={() => onConfirm(insight.id)}>Stimmt</button>
              <button type="button" className="wbk-btn" onClick={startEdit}>Ändern</button>
              <button type="button" className="wbk-btn" onClick={() => onReject(insight.id)}>Passt nicht</button>
              <button type="button" className="wbk-btn wbk-btn--quiet" onClick={() => setConfirmDelete(true)}>Löschen</button>
            </div>
          )}
        </>
      )}
    </article>
  );
}
