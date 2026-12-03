import { useEffect, useId, useRef, type ReactNode } from 'react';
import '../../../styles/weekbook.css';

export const WEEK_REFLECTION_NOTE = 'Alles ist freiwillig. Es gibt kein Richtig oder Falsch.';

export interface WeekReflectionShellProps {
  /** Aktuelle Frage, ab 1. */
  step: number;
  total: number;
  /** Die aktuelle Frage (SmileyChoice, MultiChoiceList o. Ä.). */
  children: ReactNode;
  /** Diese Frage überspringen. */
  onSkip: () => void;
  /** Zurück zur vorherigen Frage. Nur sichtbar, wenn gesetzt und nicht die erste Frage. */
  onBack?: () => void;
  onNext: () => void;
  /** Bei der letzten Frage heißt der Knopf „Fertig“. */
  isLast?: boolean;
  /** Titel des Wochenrückblicks. */
  title?: string;
  /** Hinweistext unter der Frage. */
  note?: string;
  /** Beschriftungen der Knöpfe. */
  labels?: Partial<{ back: string; skip: string; next: string; finish: string }>;
}

/**
 * Rahmen des Wochenrückblicks: Titel, Fortschritt „Frage n von m“, eine Frage,
 * Zurück, Überspringen, Weiter. Keine Wertung, keine Zeitmessung.
 */
export function WeekReflectionShell({
  step,
  total,
  children,
  onSkip,
  onBack,
  onNext,
  isLast = false,
  title = 'Kurz zurückschauen',
  note = WEEK_REFLECTION_NOTE,
  labels,
}: WeekReflectionShellProps) {
  const l = { back: 'Zurück', skip: 'Überspringen', next: 'Weiter', finish: 'Fertig', ...labels };
  const titleId = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const dots = Array.from({ length: total }, (_, index) => index + 1);

  // Beim Weiterblättern fokussiert die Überschrift, damit Screenreader und Tastatur mitkommen.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headRef.current?.focus();
  }, [step]);

  return (
    <section className="wbk-reflect" aria-labelledby={titleId}>
      <header className="wbk-reflect__head">
        <h2 id={titleId} ref={headRef} tabIndex={-1} className="wbk-reflect__title">
          {title}
        </h2>
        <p className="wbk-reflect__progress">
          <span>Frage {step} von {total}</span>
          <span className="wbk-reflect__dots" aria-hidden="true">
            {dots.map((n) => (
              <span
                key={n}
                className={
                  n === step ? 'wbk-dot wbk-dot--current' : n < step ? 'wbk-dot wbk-dot--done' : 'wbk-dot'
                }
              />
            ))}
          </span>
        </p>
      </header>

      <div className="wbk-reflect__body" key={step}>
        {children}
      </div>

      <p className="wbk-reflect__note">{note}</p>

      <footer className="wbk-reflect__actions">
        {onBack && step > 1 ? (
          <button type="button" className="wbk-btn wbk-btn--quiet" data-action="reflect-back" onClick={onBack}>{l.back}</button>
        ) : null}
        <button type="button" className="wbk-btn wbk-btn--quiet" data-action="reflect-skip" onClick={onSkip}>{l.skip}</button>
        <button type="button" className="wbk-btn wbk-btn--primary wbk-reflect__next" data-action="reflect-next" onClick={onNext}>
          {isLast ? l.finish : l.next}
        </button>
      </footer>
    </section>
  );
}
