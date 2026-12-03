import { useEffect, useId, useRef, type ReactNode } from 'react';
import '../../../styles/daily.css';
import '../../../styles/onboarding.css';

export const DAILY_REFLECTION_NOTE = 'Alles ist freiwillig. Es gibt kein Richtig oder Falsch.';

export interface DailyReflectionShellProps {
  /** Aktuelle Frage, ab 1. */
  step: number;
  total: number;
  /** Die aktuelle Frage (ein Baustein, z. B. SmileyQuestion oder WorkMinutesInput). */
  children: ReactNode;
  /** Diese Frage überspringen. Der einzige Überspringen-Knopf je Schritt. */
  onSkip: () => void;
  /** Zurück zur vorherigen Frage. Nur sichtbar, wenn gesetzt und nicht die erste Frage. */
  onBack?: () => void;
  onNext: () => void;
  /** Bei der letzten Frage heißt der Knopf „Fertig“. */
  isLast?: boolean;
  /** Titel der kurzen Reflexion. */
  title?: string;
  /** Hinweistext unter der Frage. */
  note?: string;
}

/**
 * Rahmen der täglichen Reflexion (30–60 Sekunden): Titel, Fortschritt, eine Frage,
 * ein Überspringen. Keine Wertung, keine Zeitmessung.
 */
export function DailyReflectionShell({
  step,
  total,
  children,
  onSkip,
  onBack,
  onNext,
  isLast = false,
  title = 'Kurz zurückschauen',
  note = DAILY_REFLECTION_NOTE,
}: DailyReflectionShellProps) {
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
    <section className="daily-reflect" aria-labelledby={titleId}>
      <header className="daily-reflect__head">
        <h2 id={titleId} ref={headRef} tabIndex={-1} className="daily-reflect__title">
          {title}
        </h2>
        <p className="daily-reflect__progress">
          <span>Frage {step} von {total}</span>
          <span className="onb-progress__dots" aria-hidden="true">
            {dots.map((n) => (
              <span
                key={n}
                className={
                  n === step ? 'onb-dot onb-dot--current' : n < step ? 'onb-dot onb-dot--done' : 'onb-dot'
                }
              />
            ))}
          </span>
        </p>
      </header>

      <div className="daily-reflect__body" key={step}>
        {children}
      </div>

      <p className="daily-reflect__note">{note}</p>

      <footer className="daily-reflect__actions">
        {onBack && step > 1 ? (
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onBack}>Zurück</button>
        ) : null}
        <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        <button type="button" className="onb-btn onb-btn--primary daily-reflect__next" onClick={onNext}>
          {isLast ? 'Fertig' : 'Weiter'}
        </button>
      </footer>
    </section>
  );
}
