import { useId, type ReactNode } from 'react';
import '../../../styles/weekbook.css';

export interface BookSectionProps {
  /** Überschrift des Abschnitts, z. B. „Aufgaben“. */
  title: string;
  /** Inhalt des Abschnitts. Leere Abschnitte bitte gar nicht rendern. */
  children: ReactNode;
}

/** Abschnitt einer Wochenseite: Überschrift auf einer Linie, darunter der Inhalt. */
export function BookSection({ title, children }: BookSectionProps) {
  const headingId = useId();
  return (
    <section className="wbk-book" aria-labelledby={headingId}>
      <h3 id={headingId} className="wbk-book__title">{title}</h3>
      <div className="wbk-book__body">{children}</div>
    </section>
  );
}
