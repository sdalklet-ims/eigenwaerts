// Modales Sheet (unten) bzw. kurzer Dialog (mittig) auf Basis von <dialog>:
// Fokusfalle, Escape und Ruecksprung des Fokus liefert der Browser.

import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface SheetProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  variant?: 'sheet' | 'dialog';
  /** Testkennung / Styling. */
  name?: string;
}

export function Sheet({ title, onClose, children, variant = 'sheet', name }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) {
      try {
        d.showModal();
      } catch {
        d.setAttribute('open', '');
      }
      // Fokus auf die Überschrift statt aufs erste Feld: auf dem iPad soll nicht
      // sofort die Bildschirmtastatur erscheinen.
      titleRef.current?.focus({ preventScroll: true });
    }
    return () => {
      if (d.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`sheet sheet--${variant}`}
      data-sheet={name}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close.current(); // Tipp auf den Hintergrund
      }}
    >
      <div className="sheet__inner">
        <h2 id={titleId} ref={titleRef} className="sheet__title" tabIndex={-1}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

export interface Choice {
  value: string;
  label: string;
  primary?: boolean;
}

export interface ChoiceSpec {
  title: string;
  text?: string;
  choices: Choice[];
  /** Antwort bei Escape/Hintergrund. */
  dismissValue: string;
}

export function ChoiceDialog({ spec, onAnswer }: { spec: ChoiceSpec; onAnswer: (value: string) => void }) {
  return (
    <Sheet title={spec.title} variant="dialog" name="choice" onClose={() => onAnswer(spec.dismissValue)}>
      {spec.text && <p className="sheet__text">{spec.text}</p>}
      <div className="sheet__actions sheet__actions--stack">
        {spec.choices.map((c) => (
          <button
            key={c.value}
            type="button"
            className={`btn${c.primary ? ' btn--primary' : ''}`}
            onClick={() => onAnswer(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
