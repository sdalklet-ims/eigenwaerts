// Eigene Aufgabe eintragen (z. B. etwas, das nicht im Wochenplan steht).
// Seiten werden frei eingegeben („24-27, 30“) und freundlich geprueft (parsePageInput).

import { useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/homework.css';
import type { IsoDate, WeekId } from '../../../types';
import { Sheet } from '../../calendar/ui/Sheet';
import { MANUAL_LIMITS, parsePageInput, type FieldError, type ManualAssignmentInput } from '../logic';

export interface ManualSheetProps {
  weekId: WeekId;
  /** Bekannte Fächer als schnelle Auswahl. */
  subjects: readonly string[];
  onSubmit: (input: ManualAssignmentInput) => Promise<{ ok: boolean; errors: FieldError[]; message: string }>;
  onClose: () => void;
}

export function ManualSheet({ weekId, subjects, onSubmit, onClose }: ManualSheetProps) {
  const [subject, setSubject] = useState('');
  const [material, setMaterial] = useState('');
  const [description, setDescription] = useState('');
  const [pages, setPages] = useState('');
  const [required, setRequired] = useState(true);
  const [due, setDue] = useState<IsoDate | ''>('');
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [busy, setBusy] = useState(false);

  const errorFor = (field: FieldError['field']) => errors.find((e) => e.field === field)?.message ?? null;
  const pageCheck = pages.trim() === '' ? null : parsePageInput(pages);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await onSubmit({
        subject,
        material: material.trim() === '' ? null : material,
        description,
        pages,
        required,
        dueDate: due === '' ? null : due,
        weekId,
      });
      if (!r.ok) setErrors(r.errors.length ? r.errors : [{ field: 'description', message: r.message }]);
    } finally {
      setBusy(false);
    }
  };

  const err = (field: FieldError['field']) => {
    const text = errorFor(field);
    return text ? (
      <span className="field__error" role="alert">
        💬 {text}
      </span>
    ) : null;
  };

  return (
    <Sheet name="manual" title="✏️ Eigene Aufgabe eintragen" onClose={onClose}>
      <label className="field">
        <span className="field__label">Fach</span>
        <input
          className="field__input"
          name="subject"
          value={subject}
          maxLength={MANUAL_LIMITS.subject}
          autoComplete="off"
          onChange={(e) => setSubject(e.target.value)}
        />
        {err('subject')}
      </label>
      {subjects.length > 0 && (
        <div className="manual__subjects" role="group" aria-label="Fach auswählen">
          {subjects.map((s) => (
            <button key={s} type="button" className="chip-btn" aria-pressed={s === subject} onClick={() => setSubject(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <label className="field">
        <span className="field__label">Was ist zu tun?</span>
        <textarea
          className="field__input field__input--area"
          name="description"
          value={description}
          rows={2}
          maxLength={MANUAL_LIMITS.description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {err('description')}
      </label>
      <div className="sheet__pair">
        <label className="field">
          <span className="field__label">Material (wenn du magst)</span>
          <input
            className="field__input"
            name="material"
            value={material}
            maxLength={MANUAL_LIMITS.material}
            placeholder="z. B. Arbeitsheft"
            onChange={(e) => setMaterial(e.target.value)}
          />
          {err('material')}
        </label>
        <label className="field">
          <span className="field__label">Seiten (wenn es welche gibt)</span>
          <input
            className="field__input"
            name="pages"
            value={pages}
            inputMode="text"
            placeholder="z. B. 24-27, 30"
            onChange={(e) => {
              setPages(e.target.value);
              setErrors((list) => list.filter((x) => x.field !== 'pages'));
            }}
          />
          {err('pages') ??
            (pageCheck && !pageCheck.ok ? (
              <span className="field__error" role="status">
                💬 {pageCheck.message}
              </span>
            ) : null)}
        </label>
      </div>
      <fieldset className="field">
        <legend className="field__label">Muss oder darf?</legend>
        <div className="toggle2">
          <button type="button" className="toggle2__btn" aria-pressed={required} onClick={() => setRequired(true)}>
            ! Pflicht
          </button>
          <button type="button" className="toggle2__btn" aria-pressed={!required} onClick={() => setRequired(false)}>
            + freiwillig
          </button>
        </div>
      </fieldset>
      <label className="field">
        <span className="field__label">Abgabe (wenn es eine gibt)</span>
        <input className="field__input" type="date" name="due" value={due} onChange={(e) => setDue(e.target.value)} />
        {err('dueDate')}
      </label>
      {err('weekId')}
      <div className="sheet__actions">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="btn btn--primary" data-action="save-manual" disabled={busy} onClick={() => void submit()}>
          ✓ Eintragen
        </button>
      </div>
    </Sheet>
  );
}
