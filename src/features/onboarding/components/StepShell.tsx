import { useId, type ReactNode } from 'react';
import '../../../styles/onboarding.css';

export interface StepShellProps {
  title: string;
  subtitle?: string;
  /** Aktueller Schritt, 1-basiert. */
  step: number;
  /** Anzahl aller Schritte. */
  total: number;
  /** Fehlt der Wert, erscheint kein „Zurück“ (z. B. im ersten Schritt). */
  onBack?: () => void;
  onNext: () => void;
  /** Fehlt der Wert, erscheint kein „Überspringen“. */
  onSkip?: () => void;
  nextDisabled?: boolean;
  nextLabel?: string;
  backLabel?: string;
  skipLabel?: string;
  children?: ReactNode;
}

/** Rahmen für einen Schritt: Fortschritt, Titel, Inhalt und Schaltflächen. */
export function StepShell({
  title,
  subtitle,
  step,
  total,
  onBack,
  onNext,
  onSkip,
  nextDisabled = false,
  nextLabel = 'Weiter',
  backLabel = 'Zurück',
  skipLabel = 'Überspringen',
  children,
}: StepShellProps) {
  const titleId = useId();
  const safeTotal = Math.max(1, total);
  const safeStep = Math.min(Math.max(1, step), safeTotal);
  const dots = Array.from({ length: safeTotal }, (_, index) => {
    const n = index + 1;
    if (n < safeStep) return 'onb-dot onb-dot--done';
    if (n === safeStep) return 'onb-dot onb-dot--current';
    return 'onb-dot';
  });

  return (
    <section className="onb-shell" aria-labelledby={titleId}>
      <header className="onb-shell__head">
        <div className="onb-progress">
          <p className="onb-progress__text">
            Schritt {safeStep} von {safeTotal}
          </p>
          <div className="onb-progress__dots" aria-hidden="true">
            {dots.map((className, index) => (
              <span key={index} className={className} />
            ))}
          </div>
        </div>
        <h2 id={titleId} className="onb-shell__title">
          {title}
        </h2>
        {subtitle ? <p className="onb-shell__subtitle">{subtitle}</p> : null}
      </header>

      <div className="onb-shell__main">{children}</div>

      <footer className="onb-shell__actions">
        <div className="onb-shell__group">
          {onBack ? (
            <button type="button" className="onb-btn onb-btn--quiet" onClick={onBack}>
              {backLabel}
            </button>
          ) : null}
        </div>
        <div className="onb-shell__group onb-shell__group--end">
          {onSkip ? (
            <button type="button" className="onb-btn onb-btn--text" onClick={onSkip}>
              {skipLabel}
            </button>
          ) : null}
          <button type="button" className="onb-btn onb-btn--primary" disabled={nextDisabled} onClick={onNext}>
            {nextLabel}
          </button>
        </div>
      </footer>
    </section>
  );
}
