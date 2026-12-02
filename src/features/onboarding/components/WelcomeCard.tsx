import { useId } from 'react';
import '../../../styles/onboarding.css';

export interface WelcomeCardProps {
  onStart: () => void;
  title?: string;
  text?: string;
  buttonLabel?: string;
}

/** Begrüßung zum Start mit Logo. */
export function WelcomeCard({
  onStart,
  title = 'Hallo!',
  text = 'Schön, dass du da bist. Ich zeige dir, wie du deine Woche selbst planen kannst.',
  buttonLabel = 'Los geht’s',
}: WelcomeCardProps) {
  const titleId = useId();
  return (
    <section className="onb-welcome" aria-labelledby={titleId}>
      <img
        className="onb-welcome__logo"
        src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
        alt="eigenwärts. Logo"
        width={112}
        height={112}
      />
      <h2 id={titleId} className="onb-welcome__title">
        {title}
      </h2>
      <p className="onb-welcome__text">{text}</p>
      <button type="button" className="onb-btn onb-btn--primary onb-btn--big" onClick={onStart}>
        {buttonLabel}
      </button>
    </section>
  );
}
