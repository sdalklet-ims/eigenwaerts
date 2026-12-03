import { useId, useState } from 'react';
import '../../../styles/weekbook.css';

export interface OwnInsightFormProps {
  /** Speichern eines eigenen Textes (nur nicht leer). Danach leert sich das Feld. */
  onSubmit: (text: string) => void;
  /** Beschriftung des Feldes. */
  label?: string;
}

/** Eigene Entdeckung aufschreiben: ein Textfeld und ein Speichern-Knopf. */
export function OwnInsightForm({ onSubmit, label = 'Eigene Entdeckung aufschreiben' }: OwnInsightFormProps) {
  const fieldId = useId();
  const [text, setText] = useState('');
  const trimmed = text.trim();

  const submit = () => {
    if (trimmed === '') return;
    onSubmit(trimmed);
    setText('');
  };

  return (
    <form
      className="wbk-own"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="wbk-own__label" htmlFor={fieldId}>{label}</label>
      <textarea
        id={fieldId}
        className="wbk-insight__textarea"
        rows={3}
        placeholder="Was ist dir aufgefallen?"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="wbk-insight__actions">
        <button type="submit" className="wbk-btn wbk-btn--primary" disabled={trimmed === ''}>
          Speichern
        </button>
      </div>
    </form>
  );
}
