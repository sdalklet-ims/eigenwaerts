import { useId } from 'react';
import '../../../styles/weekbook.css';
import { CheckSymbol } from './symbols';
import type { MultiChoiceOption, MultiChoiceValue } from './types';

export const EMPTY_MULTI_CHOICE: MultiChoiceValue = { selectedIds: [], other: null, unknown: false };

export interface MultiChoiceListProps {
  /** Frage als Text. */
  question: string;
  options: MultiChoiceOption[];
  value: MultiChoiceValue;
  onChange: (value: MultiChoiceValue) => void;
  /** Beschriftung für „Etwas anderes“. */
  otherLabel?: string;
  /** Beschriftung für „Das weiß ich noch nicht“. */
  unknownLabel?: string;
  /** Platzhalter im Textfeld von „Etwas anderes“. */
  otherPlaceholder?: string;
  /** Hinweis unter der Frage. */
  hint?: string;
}

/**
 * Mehrfachauswahl mit Haken-Kästchen. „Etwas anderes“ öffnet ein Textfeld,
 * „Das weiß ich noch nicht“ hebt alle anderen Angaben auf. Jede Zeile ist mindestens 48 px hoch.
 */
export function MultiChoiceList({
  question,
  options,
  value,
  onChange,
  otherLabel = 'Etwas anderes',
  unknownLabel = 'Das weiß ich noch nicht',
  otherPlaceholder = 'Schreib es hier auf',
  hint,
}: MultiChoiceListProps) {
  const groupId = useId();
  const otherChecked = value.other !== null;

  const toggleOption = (id: string, checked: boolean) => {
    const selectedIds = checked
      ? [...value.selectedIds.filter((s) => s !== id), id]
      : value.selectedIds.filter((s) => s !== id);
    onChange({ ...value, selectedIds, unknown: checked ? false : value.unknown });
  };

  const toggleOther = () => {
    if (otherChecked) {
      onChange({ ...value, other: null });
    } else {
      onChange({ ...value, other: '', unknown: false });
    }
  };

  const toggleUnknown = (checked: boolean) => {
    onChange(checked ? { selectedIds: [], other: null, unknown: true } : { ...value, unknown: false });
  };

  const rowClass = (checked: boolean) => (checked ? 'wbk-choice wbk-choice--checked' : 'wbk-choice');

  return (
    <fieldset className="wbk-choices">
      <legend className="wbk-choices__question">{question}</legend>
      {hint ? <p className="wbk-choices__hint">{hint}</p> : null}

      <div className="wbk-choices__list">
        {options.map((option) => {
          const checked = value.selectedIds.includes(option.id);
          return (
            <label key={option.id} className={rowClass(checked)}>
              <input
                type="checkbox"
                className="wbk-sr-only"
                checked={checked}
                onChange={(event) => toggleOption(option.id, event.target.checked)}
              />
              <span className="wbk-choice__box" aria-hidden="true">{checked ? <CheckSymbol size={16} /> : null}</span>
              {option.symbol ? <span className="wbk-choice__symbol" aria-hidden="true">{option.symbol}</span> : null}
              <span className="wbk-choice__label">{option.label}</span>
            </label>
          );
        })}

        <label className={rowClass(otherChecked)}>
          <input type="checkbox" className="wbk-sr-only" checked={otherChecked} onChange={toggleOther} />
          <span className="wbk-choice__box" aria-hidden="true">{otherChecked ? <CheckSymbol size={16} /> : null}</span>
          <span className="wbk-choice__label">{otherLabel}</span>
        </label>
        {otherChecked ? (
          <input
            type="text"
            className="wbk-choices__other"
            aria-label={`${otherLabel}, bitte aufschreiben`}
            id={`${groupId}-other`}
            placeholder={otherPlaceholder}
            value={value.other ?? ''}
            onChange={(event) => onChange({ ...value, other: event.target.value })}
          />
        ) : null}

        <label className={`${rowClass(value.unknown)} wbk-choice--unknown`}>
          <input
            type="checkbox"
            className="wbk-sr-only"
            checked={value.unknown}
            onChange={(event) => toggleUnknown(event.target.checked)}
          />
          <span className="wbk-choice__box" aria-hidden="true">{value.unknown ? <CheckSymbol size={16} /> : null}</span>
          <span className="wbk-choice__symbol" aria-hidden="true">❔</span>
          <span className="wbk-choice__label">{unknownLabel}</span>
        </label>
      </div>
    </fieldset>
  );
}
