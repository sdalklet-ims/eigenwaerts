import '../../../styles/onboarding.css';
import { OnbCheck } from './OnbCheck';
import { TextAddForm } from './TextAddForm';

export interface ChoiceOption {
  id: string;
  label: string;
  /** Symbol (z. B. Emoji), rein dekorativ. */
  symbol: string;
}

export interface ChoiceChipsProps {
  options: ChoiceOption[];
  /** IDs der gewählten Optionen. */
  selected: string[];
  onToggle: (id: string) => void;
  /** Sichtbare Überschrift der Gruppe. */
  legend?: string;
  /** Eigene, frei eingegebene Einträge (sind gewählt). */
  customItems?: string[];
  /** Fehlt der Wert, erscheint kein Eingabefeld. */
  onAddCustom?: (text: string) => void;
  onRemoveCustom?: (text: string) => void;
  addLabel?: string;
}

/** Mehrfachauswahl mit Symbol und Text, optional mit eigenen Einträgen. */
export function ChoiceChips({
  options,
  selected,
  onToggle,
  legend,
  customItems = [],
  onAddCustom,
  onRemoveCustom,
  addLabel = 'Etwas anderes hinzufügen',
}: ChoiceChipsProps) {
  return (
    <fieldset className="onb-chips">
      {legend ? <legend className="onb-chips__legend">{legend}</legend> : null}
      <div className="onb-chip-list">
        {options.map((option) => (
          <label key={option.id} className="onb-option onb-chip">
            <input
              type="checkbox"
              className="onb-option__input"
              checked={selected.includes(option.id)}
              onChange={() => onToggle(option.id)}
            />
            <span className="onb-chip__symbol" aria-hidden="true">
              {option.symbol}
            </span>
            <span className="onb-chip__text">{option.label}</span>
            <OnbCheck className="onb-option__mark" size={22} />
          </label>
        ))}
        {customItems.map((text) => (
          <span key={`custom-${text}`} className="onb-chip onb-chip--custom">
            <OnbCheck size={22} />
            <span className="onb-chip__text">{text}</span>
            {onRemoveCustom ? (
              <button
                type="button"
                className="onb-chip__remove"
                aria-label={`„${text}“ entfernen`}
                onClick={() => onRemoveCustom(text)}
              >
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </span>
        ))}
      </div>
      {onAddCustom ? <TextAddForm label={addLabel} buttonLabel="Hinzufügen" onAdd={onAddCustom} /> : null}
    </fieldset>
  );
}
