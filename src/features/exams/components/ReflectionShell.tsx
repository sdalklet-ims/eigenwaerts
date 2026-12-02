import { useId, type ReactNode } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';

export interface ReflectionShellProps {
  /** Name der Arbeit, z. B. „Mathearbeit“. Ergibt „Rückblick: Mathearbeit“. */
  examTitle: string;
  /** Aktuelle Frage, ab 1. */
  step: number;
  total: number;
  /** Die aktuelle Frage (ein Baustein aus ReflectionQuestions). */
  children: ReactNode;
  /** Diese Frage überspringen. Immer verfügbar. */
  onSkip: () => void;
  /** Zurück zur vorherigen Frage. Nur sichtbar, wenn gesetzt und nicht die erste Frage. */
  onBack?: () => void;
  onNext: () => void;
  /** Bei der letzten Frage heißt der Knopf „Fertig“. */
  isLast?: boolean;
}

/** Rahmen für den Rückblick: Titel, Fortschritt, Navigation. Keine Noten, nie Druck. */
export function ReflectionShell({
  examTitle,
  step,
  total,
  children,
  onSkip,
  onBack,
  onNext,
  isLast = false,
}: ReflectionShellProps) {
  const titleId = useId();
  const dots = Array.from({ length: total }, (_, index) => index + 1);

  return (
    <section className="exam-reflect" aria-labelledby={titleId}>
      <header className="exam-reflect__head">
        <h2 id={titleId} className="exam-reflect__title">Rückblick: {examTitle}</h2>
        <p className="exam-reflect__progress">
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

      <div className="exam-reflect__body" key={step}>
        {children}
      </div>

      <p className="exam-reflect__note">Hier gibt es keine Noten.</p>

      <footer className="exam-reflect__actions">
        <div className="exam-actions">
          {onBack && step > 1 ? (
            <button type="button" className="onb-btn onb-btn--quiet" onClick={onBack}>Zurück</button>
          ) : null}
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        </div>
        <button type="button" className="onb-btn onb-btn--primary" onClick={onNext}>
          {isLast ? 'Fertig' : 'Weiter'}
        </button>
      </footer>
    </section>
  );
}
