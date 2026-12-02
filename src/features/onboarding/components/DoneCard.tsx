import { useId } from 'react';
import '../../../styles/onboarding.css';
import { OnbCheck } from './OnbCheck';

export interface DoneCardProps {
  /** Vorname; fehlt er, lautet der Titel ohne Namen. */
  name?: string | null;
  title?: string;
  text?: string;
  onFinish?: () => void;
  buttonLabel?: string;
}

/** Abschluss des Onboardings. */
export function DoneCard({
  name,
  title,
  text = 'Du kannst alles später ändern.',
  onFinish,
  buttonLabel = 'Zur Woche',
}: DoneCardProps) {
  const titleId = useId();
  const trimmed = name?.trim() ?? '';
  const heading = title ?? (trimmed !== '' ? `Fertig, ${trimmed}! Das ist deine Woche.` : 'Fertig! Das ist deine Woche.');
  return (
    <section className="onb-done" aria-labelledby={titleId}>
      <OnbCheck size={88} className="onb-done__check" />
      <h2 id={titleId} className="onb-done__title">
        {heading}
      </h2>
      {text ? <p className="onb-done__text">{text}</p> : null}
      {onFinish ? (
        <button type="button" className="onb-btn onb-btn--primary onb-btn--big" onClick={onFinish}>
          {buttonLabel}
        </button>
      ) : null}
    </section>
  );
}
