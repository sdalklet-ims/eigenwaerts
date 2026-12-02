import { useId, type ChangeEvent } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';
import { OnbCheck } from '../../onboarding/components/OnbCheck';
import { SmileyScale, type SmileyValue } from '../../onboarding/components/SmileyScale';
import { StatusMark } from '../../homework/components/StatusMark';
import type { ReflectionOption } from './types';

/** Auswahlmarke: Haken wenn gewählt, leerer Kreis wenn nicht. Der Zustand steht zusätzlich als Text/Rand. */
function ChoiceMark({ selected }: { selected: boolean }) {
  return (
    <span className="exam-choice__mark" aria-hidden="true">
      {selected ? <OnbCheck size={24} /> : <StatusMark status="offen" size={22} />}
    </span>
  );
}

export interface SmileyQuestionProps {
  question: string;
  /** Beschriftungen für 😕, 😐, 😊 in dieser Reihenfolge. */
  labels: [string, string, string];
  value: SmileyValue | null;
  onChange: (value: SmileyValue) => void;
  /** Optional. Wird gesetzt, erscheint ein Überspringen-Knopf in der Frage. */
  onSkip?: () => void;
}

/** Frage mit drei Smileys. */
export function SmileyQuestion({ question, labels, value, onChange, onSkip }: SmileyQuestionProps) {
  const headingId = useId();
  const groupName = useId();
  return (
    <section className="exam-q" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-q__question">{question}</h3>
      <SmileyScale value={value} onChange={onChange} labels={labels} name={groupName} groupLabel={question} />
      {onSkip ? (
        <div className="exam-actions">
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        </div>
      ) : null}
    </section>
  );
}

export interface ThreeLevelQuestionProps {
  question: string;
  /** Drei Textstufen, von niedrig nach hoch. */
  levels: [string, string, string];
  /** Index der gewählten Stufe (0 bis 2) oder null. */
  value: 0 | 1 | 2 | null;
  onChange: (level: 0 | 1 | 2) => void;
  onSkip?: () => void;
}

const LEVEL_INDEX = [0, 1, 2] as const;

/** Frage mit drei großen Textstufen. Gewählt: Haken, dicker Rand und Text. */
export function ThreeLevelQuestion({ question, levels, value, onChange, onSkip }: ThreeLevelQuestionProps) {
  const headingId = useId();
  return (
    <section className="exam-q" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-q__question">{question}</h3>
      <div className="exam-levels" role="radiogroup" aria-labelledby={headingId}>
        {LEVEL_INDEX.map((index) => {
          const selected = value === index;
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={selected}
              className={selected ? 'exam-level exam-level--selected' : 'exam-level'}
              onClick={() => onChange(index)}
            >
              <span className="exam-level__text">{levels[index]}</span>
              <ChoiceMark selected={selected} />
            </button>
          );
        })}
      </div>
      {onSkip ? (
        <div className="exam-actions">
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        </div>
      ) : null}
    </section>
  );
}

export interface MultiChoiceQuestionProps {
  question: string;
  options: ReflectionOption[];
  /** IDs der gewählten Optionen. */
  selected: string[];
  onToggle: (id: string) => void;
  /** „Etwas anderes“ mit optionalem Textfeld. Fehlt der Wert, gibt es diese Option nicht. */
  other?: {
    label?: string;
    selected: boolean;
    text: string;
    onToggle: () => void;
    onTextChange: (text: string) => void;
  };
  onSkip?: () => void;
}

/** Mehrfachauswahl mit Chips. */
export function MultiChoiceQuestion({ question, options, selected, onToggle, other, onSkip }: MultiChoiceQuestionProps) {
  const textId = useId();
  const headingId = useId();
  const otherLabel = other?.label ?? 'Etwas anderes';

  return (
    <section className="exam-q" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-q__question">{question}</h3>
      <p className="exam-q__hint">Mehrere Antworten sind möglich.</p>
      <div className="exam-choices" role="group" aria-labelledby={headingId}>
        {options.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label key={option.id} className="onb-option onb-chip exam-choice">
              <input
                type="checkbox"
                className="onb-option__input"
                checked={checked}
                onChange={() => onToggle(option.id)}
              />
              {option.symbol ? <span className="onb-chip__symbol" aria-hidden="true">{option.symbol}</span> : null}
              <span className="exam-choice__text">{option.label}</span>
              <ChoiceMark selected={checked} />
            </label>
          );
        })}
        {other ? (
          <label className="onb-option onb-chip exam-choice">
            <input
              type="checkbox"
              className="onb-option__input"
              checked={other.selected}
              onChange={() => other.onToggle()}
            />
            <span className="exam-choice__text">{otherLabel}</span>
            <ChoiceMark selected={other.selected} />
          </label>
        ) : null}
      </div>
      {other && other.selected ? (
        <div className="exam-field">
          <label htmlFor={textId} className="exam-field__label">Was denn genau? (optional)</label>
          <input
            id={textId}
            className="onb-input"
            type="text"
            value={other.text}
            maxLength={60}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event: ChangeEvent<HTMLInputElement>) => other.onTextChange(event.target.value)}
          />
        </div>
      ) : null}
      {onSkip ? (
        <div className="exam-actions">
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        </div>
      ) : null}
    </section>
  );
}

export interface SingleChoiceQuestionProps {
  question: string;
  options: ReflectionOption[];
  /** ID der gewählten Option oder null. */
  value: string | null;
  onChange: (id: string) => void;
  onSkip?: () => void;
}

/** Einzelauswahl mit Radio-Eingaben (Tastatur und Screenreader bleiben erhalten). */
export function SingleChoiceQuestion({ question, options, value, onChange, onSkip }: SingleChoiceQuestionProps) {
  const headingId = useId();
  const groupName = useId();
  return (
    <section className="exam-q" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-q__question">{question}</h3>
      <div className="exam-choices" role="radiogroup" aria-labelledby={headingId}>
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <label key={option.id} className="onb-option onb-chip exam-choice">
              <input
                type="radio"
                className="onb-option__input"
                name={groupName}
                value={option.id}
                checked={selected}
                onChange={() => onChange(option.id)}
              />
              {option.symbol ? <span className="onb-chip__symbol" aria-hidden="true">{option.symbol}</span> : null}
              <span className="exam-choice__text">{option.label}</span>
              <ChoiceMark selected={selected} />
            </label>
          );
        })}
      </div>
      {onSkip ? (
        <div className="exam-actions">
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>Überspringen</button>
        </div>
      ) : null}
    </section>
  );
}
