// Detail-Sheet: Alternative zum Ziehen. Jede Taste wirkt sofort (kein Speichern-Button)
// und ist rueckgaengig zu machen; Ablehnungen erscheinen freundlich im Sheet.

import { useEffect, useState } from 'react';
import type { IsoDate } from '../../../types';
import { GRID_STEP_MINUTES, minutesToTime, timeToMinutes, type DayBounds } from '../logic';
import { WEEKDAYS_LONG } from '../components/format';
import { symbolFor } from '../components/kinds';
import type { ViewEntry } from '../state/weekData';
import { Sheet } from './Sheet';
import { DayPicker, DurationStepper, TimeStepper } from './controls';

export interface EntryPatch {
  date?: IsoDate;
  startTime?: string;
  endTime?: string;
  title?: string;
}

export interface EntrySheetProps {
  entry: ViewEntry;
  /** Montag bis Freitag der angezeigten Woche. */
  dates: readonly IsoDate[];
  bounds: DayBounds;
  /** Freundliche Rueckmeldung (Ablehnung oder Hinweis). */
  message: string | null;
  /** Einleitende Frage, z. B. nach einer Hort-Aenderung. */
  intro?: string;
  doneLabel?: string;
  onApply: (patch: EntryPatch) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function EntrySheet({ entry, dates, bounds, message, intro, doneLabel = 'Fertig', onApply, onRemove, onClose }: EntrySheetProps) {
  const start = timeToMinutes(entry.startTime);
  const end = timeToMinutes(entry.endTime);
  const duration = end - start;
  const [title, setTitle] = useState(entry.title);
  useEffect(() => setTitle(entry.title), [entry.title]);

  const commitTitle = () => {
    if (title.trim() !== '' && title.trim() !== entry.title) onApply({ title: title.trim() });
    else setTitle(entry.title);
  };

  const dayIndex = dates.indexOf(entry.date);
  const setStart = (m: number) => {
    const s = Math.max(bounds.startMinutes, Math.min(m, bounds.endMinutes - duration));
    onApply({ startTime: minutesToTime(s), endTime: minutesToTime(s + duration) });
  };
  const setDuration = (d: number) => {
    const e = Math.min(bounds.endMinutes, start + Math.max(GRID_STEP_MINUTES, d));
    onApply({ endTime: minutesToTime(e) });
  };

  return (
    <Sheet
      name="entry"
      onClose={() => {
        commitTitle();
        onClose();
      }}
      title={
        <>
          <span aria-hidden="true">{symbolFor(entry.kind, entry.collisionClass)} </span>
          {entry.title}
        </>
      }
    >
      {intro && <p className="sheet__intro">{intro}</p>}
      <p className="sheet__summary" data-summary="">
        {dayIndex >= 0 ? WEEKDAYS_LONG[dayIndex] : entry.date} · {entry.startTime} – {entry.endTime}
        {entry.series && <span className="sheet__badge">🔁 jede Woche</span>}
      </p>

      <label className="field">
        <span className="field__label">Name</span>
        <input
          className="field__input"
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitTitle();
          }}
        />
      </label>

      <DayPicker dates={dates} value={entry.date} onChange={(date) => onApply({ date })} />
      <div className="sheet__pair">
      <TimeStepper
        name="beginn"
        label="Beginn"
        minutes={start}
        min={bounds.startMinutes}
        max={bounds.endMinutes - duration}
        onChange={setStart}
      />
      <DurationStepper duration={duration} maxDuration={bounds.endMinutes - start} onChange={setDuration} />
      </div>

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        <button type="button" className="btn btn--quiet" onClick={onRemove}>
          🗑️ Entfernen
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            commitTitle();
            onClose();
          }}
        >
          ✓ {doneLabel}
        </button>
      </div>
    </Sheet>
  );
}
