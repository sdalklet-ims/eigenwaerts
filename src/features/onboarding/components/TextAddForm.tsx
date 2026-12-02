import { useId, useState, type FormEvent } from 'react';
import '../../../styles/onboarding.css';

export interface TextAddFormProps {
  label: string;
  buttonLabel: string;
  onAdd: (text: string) => void;
  maxLength?: number;
}

/** Textfeld mit Button zum Hinzufügen. Leere Eingaben werden nicht übergeben. Intern genutzt. */
export function TextAddForm({ label, buttonLabel, onAdd, maxLength = 40 }: TextAddFormProps) {
  const inputId = useId();
  const [text, setText] = useState('');
  const trimmed = text.trim();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (trimmed === '') return;
    onAdd(trimmed);
    setText('');
  }

  return (
    <form className="onb-add" onSubmit={handleSubmit}>
      <label htmlFor={inputId} className="onb-add__label">
        {label}
      </label>
      <div className="onb-add__row">
        <input
          id={inputId}
          className="onb-input onb-add__input"
          type="text"
          value={text}
          maxLength={maxLength}
          autoCapitalize="sentences"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="onb-btn onb-btn--secondary" disabled={trimmed === ''}>
          {buttonLabel}
        </button>
      </div>
    </form>
  );
}
