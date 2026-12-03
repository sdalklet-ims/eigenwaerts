import '../../../styles/weekbook.css';

export const REASSESS_QUESTION = 'Möchtest du ein paar Fragen vom Anfang noch einmal beantworten?';

export interface ReassessInviteProps {
  onAccept: () => void;
  onLater: () => void;
  /** Frage als Text. */
  question?: string;
  /** Kurzer Hinweis unter der Frage. */
  hint?: string;
  acceptLabel?: string;
  laterLabel?: string;
}

/** Einladung, die Fragen vom Anfang noch einmal zu beantworten. „Später“ ist gleichwertig. */
export function ReassessInvite({
  onAccept,
  onLater,
  question = REASSESS_QUESTION,
  hint,
  acceptLabel = 'Ja, gern',
  laterLabel = 'Später',
}: ReassessInviteProps) {
  return (
    <aside className="wbk-invite" data-reassess="">
      <p className="wbk-invite__question">{question}</p>
      {hint ? <p className="wbk-invite__hint">{hint}</p> : null}
      <div className="wbk-invite__actions">
        <button type="button" className="wbk-btn wbk-btn--primary" data-action="reassess-accept" onClick={onAccept}>{acceptLabel}</button>
        <button type="button" className="wbk-btn wbk-btn--quiet" data-action="reassess-later" onClick={onLater}>{laterLabel}</button>
      </div>
    </aside>
  );
}
