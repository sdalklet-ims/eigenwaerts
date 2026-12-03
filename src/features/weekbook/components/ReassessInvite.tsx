import '../../../styles/weekbook.css';

export const REASSESS_QUESTION = 'Möchtest du ein paar Fragen vom Anfang noch einmal beantworten?';

export interface ReassessInviteProps {
  onAccept: () => void;
  onLater: () => void;
  /** Frage als Text. */
  question?: string;
}

/** Einladung, die Fragen vom Anfang noch einmal zu beantworten. „Später“ ist gleichwertig. */
export function ReassessInvite({ onAccept, onLater, question = REASSESS_QUESTION }: ReassessInviteProps) {
  return (
    <aside className="wbk-invite">
      <p className="wbk-invite__question">{question}</p>
      <div className="wbk-invite__actions">
        <button type="button" className="wbk-btn wbk-btn--primary" onClick={onAccept}>Ja, gern</button>
        <button type="button" className="wbk-btn wbk-btn--quiet" onClick={onLater}>Später</button>
      </div>
    </aside>
  );
}
