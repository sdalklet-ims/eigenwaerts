// Neuer Eintrag: Art, Name, Tag, Beginn, Ende, jede Woche ja/nein.

import { useState } from 'react';
import type { IsoDate } from '../../../types';
import { GRID_STEP_MINUTES, minutesToTime, type DayBounds } from '../logic';
import type { CreateDraft } from '../state/planner';
import { Sheet } from './Sheet';
import { DayPicker, TimeStepper } from './controls';
import { KIND_OPTIONS, type KindOption } from './entryKinds';

export interface CreateSheetProps {
  dates: readonly IsoDate[];
  bounds: DayBounds;
  initialDate: IsoDate;
  initialStart: number;
  message: string | null;
  /** Dauer einer neuen Lernzeit (Einstellung „Standard-Paketlänge“), Standard 30. */
  learnMinutes?: number;
  onSubmit: (draft: CreateDraft, fallbackTitle: string) => void;
  onClose: () => void;
}

const DEFAULT_KIND = KIND_OPTIONS.find((k) => k.key === 'lernen') ?? KIND_OPTIONS[0]!;

export function CreateSheet({ dates, bounds, initialDate, initialStart, message, learnMinutes, onSubmit, onClose }: CreateSheetProps) {
  const minutesFor = (o: KindOption) => (o.key === 'lernen' && learnMinutes ? learnMinutes : o.defaultMinutes);
  const latestStart = bounds.endMinutes - GRID_STEP_MINUTES;
  const [option, setOption] = useState<KindOption>(DEFAULT_KIND);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState(Math.min(Math.max(initialStart, bounds.startMinutes), latestStart));
  const [end, setEnd] = useState(Math.min(bounds.endMinutes, start + minutesFor(DEFAULT_KIND)));
  const [repeat, setRepeat] = useState(false);

  const chooseKind = (o: KindOption) => {
    setOption(o);
    setEnd(Math.min(bounds.endMinutes, start + minutesFor(o)));
  };
  const changeStart = (m: number) => {
    const duration = end - start;
    setStart(m);
    setEnd(Math.min(bounds.endMinutes, m + duration));
  };

  const submit = () => {
    const draft: CreateDraft = {
      title,
      kind: option.kind,
      date,
      startTime: minutesToTime(start),
      endTime: minutesToTime(Math.max(end, start + GRID_STEP_MINUTES)),
      repeat,
    };
    if (option.collisionClass) draft.collisionClass = option.collisionClass;
    onSubmit(draft, option.label);
  };

  return (
    <Sheet name="create" title="➕ Neuer Eintrag" onClose={onClose}>
      <fieldset className="field">
        <legend className="field__label">Was ist es?</legend>
        <div className="kindpick">
          {KIND_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              className={`kindpick__btn kindpick__btn--${o.kind}`}
              aria-pressed={o.key === option.key}
              data-kind-option={o.key}
              onClick={() => chooseKind(o)}
            >
              <span aria-hidden="true">{o.symbol}</span> {o.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span className="field__label">Name (wenn du magst)</span>
        <input
          className="field__input"
          value={title}
          maxLength={60}
          placeholder={option.label}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <DayPicker dates={dates} value={date} onChange={setDate} />
      <div className="sheet__pair">
      <TimeStepper name="beginn" label="Beginn" minutes={start} min={bounds.startMinutes} max={latestStart} onChange={changeStart} />
      <TimeStepper
        name="ende"
        label="Ende"
        minutes={end}
        min={start + GRID_STEP_MINUTES}
        max={bounds.endMinutes}
        onChange={setEnd}
      />
      </div>

      <fieldset className="field">
        <legend className="field__label">Jede Woche wiederholen?</legend>
        <div className="toggle2">
          <button type="button" className="toggle2__btn" aria-pressed={repeat} onClick={() => setRepeat(true)}>
            🔁 Ja, jede Woche
          </button>
          <button type="button" className="toggle2__btn" aria-pressed={!repeat} onClick={() => setRepeat(false)}>
            1️⃣ Nein, nur einmal
          </button>
        </div>
      </fieldset>

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="btn btn--primary" data-action="create" onClick={submit}>
          ✓ Eintragen
        </button>
      </div>
    </Sheet>
  );
}
