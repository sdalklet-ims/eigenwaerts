import '../../../styles/daily.css';

export interface ReflectionInviteProps {
  /** Die Frage des Angebots. */
  question?: string;
  acceptLabel?: string;
  declineLabel?: string;
  onAccept: () => void;
  onDecline: () => void;
}

/** Dezentes Angebot zur Tagesreflexion. Kein Dialog, kein Fenster über dem Plan. */
export function ReflectionInvite({
  question = 'Möchtest du kurz zurückschauen?',
  acceptLabel = 'Ja, gern',
  declineLabel = 'Nicht jetzt',
  onAccept,
  onDecline,
}: ReflectionInviteProps) {
  return (
    <section className="daily-invite" aria-label="Kurz zurückschauen">
      <p className="daily-invite__text">
        <span aria-hidden="true">💭 </span>
        {question}
      </p>
      <div className="daily-invite__actions">
        <button type="button" className="daily-invite__btn daily-invite__btn--primary" onClick={onAccept}>
          {acceptLabel}
        </button>
        <button type="button" className="daily-invite__btn" onClick={onDecline}>
          {declineLabel}
        </button>
      </div>
    </section>
  );
}
