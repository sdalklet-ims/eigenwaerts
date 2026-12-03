import '../../../styles/weekbook.css';

export const WEEK_EMPTY_TEXT = 'Hier gibt es noch nichts. Das ist okay.';
export const WEEK_ERROR_TEXT = 'Das hat gerade nicht geklappt. Du kannst es gleich noch einmal probieren.';

export interface WeekStateNoticeProps {
  /** „empty“ = noch keine Woche, „error“ = etwas hat nicht geklappt. */
  variant: 'empty' | 'error';
  /** Eigener Text. Fehlt er, gilt der Standardtext der Variante. */
  text?: string;
  /** Nur bei „error“: erneut versuchen. */
  onRetry?: () => void;
  retryLabel?: string;
}

/** Ruhiger Leer- oder Fehlerzustand mit freundlichem Text. Kein Alarm, keine Warnfarbe. */
export function WeekStateNotice({ variant, text, onRetry, retryLabel = 'Noch einmal versuchen' }: WeekStateNoticeProps) {
  const message = text ?? (variant === 'error' ? WEEK_ERROR_TEXT : WEEK_EMPTY_TEXT);
  return (
    <div className="wbk-empty" role={variant === 'error' ? 'status' : undefined}>
      <p className="wbk-empty__text">{message}</p>
      {variant === 'error' && onRetry ? (
        <button type="button" className="wbk-btn" onClick={onRetry}>{retryLabel}</button>
      ) : null}
    </div>
  );
}
