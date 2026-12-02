import { useId, useState } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';
import { ChoiceChips } from '../../onboarding/components/ChoiceChips';
import { TimeEstimatePicker } from '../../homework/components/TimeEstimatePicker';

export interface AddPackageFormValue {
  title: string;
  topics: string[];
  /** null = keine Schätzung eingetragen. */
  plannedMinutes: number | null;
}

export interface AddPackageFormProps {
  /** Bekannte Themen der Arbeit, zur Auswahl. Leer, wenn die Themen unbekannt sind. */
  topics: string[];
  /** false = Überschrift „Was möchtest du für diese Arbeit üben?“. */
  topicsKnown: boolean;
  onSubmit: (value: AddPackageFormValue) => void;
  onCancel?: () => void;
  /** Platzhalter im Namensfeld. */
  placeholder?: string;
}

/**
 * Lernpaket anlegen. Startet leer: nichts wird vorbefüllt. Das Kind benennt das Paket
 * selbst und wählt Themen nur, wenn es mag.
 */
export function AddPackageForm({
  topics,
  topicsKnown,
  onSubmit,
  onCancel,
  placeholder = 'z. B. Einmaleins wiederholen',
}: AddPackageFormProps) {
  const nameId = useId();
  const headingId = useId();
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [minutes, setMinutes] = useState<number | null>(null);
  const trimmed = title.trim();

  const chipOptions = topics.map((topic) => ({ id: topic, label: topic, symbol: '•' }));

  function toggleTopic(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function addCustom(text: string) {
    if (topics.includes(text) || custom.includes(text)) return;
    setCustom((current) => [...current, text]);
  }

  function removeCustom(text: string) {
    setCustom((current) => current.filter((item) => item !== text));
  }

  function handleSubmit() {
    if (trimmed === '') return;
    const knownChosen = topics.filter((topic) => selected.includes(topic));
    onSubmit({ title: trimmed, topics: [...knownChosen, ...custom], plannedMinutes: minutes });
  }

  return (
    <section className="exam-add" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-add__heading">
        {topicsKnown ? 'Neues Lernpaket' : 'Was möchtest du für diese Arbeit üben?'}
      </h3>

      <div className="exam-field">
        <label htmlFor={nameId} className="exam-field__label">Wie heißt dein Lernpaket?</label>
        <input
          id={nameId}
          className="onb-input exam-add__name"
          type="text"
          value={title}
          placeholder={placeholder}
          maxLength={60}
          autoCapitalize="sentences"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <div className="exam-add__topics">
        <ChoiceChips
          legend="Welche Themen gehören dazu? (optional)"
          options={chipOptions}
          selected={selected}
          onToggle={toggleTopic}
          customItems={custom}
          onAddCustom={addCustom}
          onRemoveCustom={removeCustom}
          addLabel="Eigenes Thema hinzufügen"
        />
      </div>

      <TimeEstimatePicker value={minutes} onChange={setMinutes} />

      <div className="exam-actions">
        <button
          type="button"
          className="onb-btn onb-btn--primary"
          disabled={trimmed === ''}
          onClick={handleSubmit}
        >
          Paket anlegen
        </button>
        {onCancel ? (
          <button type="button" className="onb-btn onb-btn--quiet" onClick={onCancel}>
            Abbrechen
          </button>
        ) : null}
      </div>
    </section>
  );
}
