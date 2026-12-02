// Grosse, touchtaugliche Bedienelemente fuer Tag, Uhrzeit und Dauer.

import type { IsoDate } from '../../../types';
import { GRID_STEP_MINUTES, formatDurationShort, minutesToTime } from '../logic';
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, formatDayMonth } from '../components/format';

export function DayPicker({
  dates,
  value,
  onChange,
  label = 'Tag',
}: {
  /** Montag bis Freitag. */
  dates: readonly IsoDate[];
  value: IsoDate;
  onChange: (date: IsoDate) => void;
  label?: string;
}) {
  return (
    <fieldset className="field">
      <legend className="field__label">{label}</legend>
      <div className="daypick">
        {dates.slice(0, 5).map((d, i) => (
          <button
            key={d}
            type="button"
            className="daypick__btn"
            aria-pressed={d === value}
            aria-label={`${WEEKDAYS_LONG[i]}, ${formatDayMonth(d)}`}
            onClick={() => onChange(d)}
          >
            <span className="daypick__day">{WEEKDAYS_SHORT[i]}</span>
            <span className="daypick__date">{formatDayMonth(d)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Alle 15-Minuten-Zeiten von from bis to (einschliesslich). */
export function timeOptions(from: number, to: number): number[] {
  const out: number[] = [];
  for (let m = from; m <= to; m += GRID_STEP_MINUTES) out.push(m);
  return out;
}

export function TimeStepper({
  label,
  minutes,
  min,
  max,
  onChange,
  name,
}: {
  label: string;
  minutes: number;
  min: number;
  max: number;
  onChange: (minutes: number) => void;
  /** Kennung fuer Tests/Barrierefreiheit, z. B. "beginn". */
  name: string;
}) {
  const options = timeOptions(min, max);
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field__label">{label}</span>
      <div className="stepper">
        <button
          type="button"
          className="stepper__btn"
          data-step={`${name}-minus`}
          aria-label={`${label} 15 Minuten früher`}
          disabled={minutes - GRID_STEP_MINUTES < min}
          onClick={() => onChange(minutes - GRID_STEP_MINUTES)}
        >
          − 15 Min
        </button>
        <select
          className="stepper__select"
          aria-label={`${label}, Uhrzeit`}
          data-select={name}
          value={minutes}
          onChange={(e) => onChange(Number(e.target.value))}
        >
          {!options.includes(minutes) && <option value={minutes}>{minutesToTime(Math.max(0, Math.min(1440, minutes)))}</option>}
          {options.map((m) => (
            <option key={m} value={m}>
              {minutesToTime(m)} Uhr
            </option>
          ))}
        </select>
        <button
          type="button"
          className="stepper__btn"
          data-step={`${name}-plus`}
          aria-label={`${label} 15 Minuten später`}
          disabled={minutes + GRID_STEP_MINUTES > max}
          onClick={() => onChange(minutes + GRID_STEP_MINUTES)}
        >
          + 15 Min
        </button>
      </div>
    </div>
  );
}

export function DurationStepper({
  duration,
  maxDuration,
  onChange,
}: {
  duration: number;
  maxDuration: number;
  onChange: (duration: number) => void;
}) {
  return (
    <div className="field" role="group" aria-label="Dauer">
      <span className="field__label">Dauer</span>
      <div className="stepper">
        <button
          type="button"
          className="stepper__btn"
          data-step="dauer-minus"
          aria-label="15 Minuten kürzer"
          disabled={duration - GRID_STEP_MINUTES < GRID_STEP_MINUTES}
          onClick={() => onChange(duration - GRID_STEP_MINUTES)}
        >
          − 15 Min
        </button>
        <output className="stepper__value" aria-live="polite">
          {formatDurationShort(duration)}
        </output>
        <button
          type="button"
          className="stepper__btn"
          data-step="dauer-plus"
          aria-label="15 Minuten länger"
          disabled={duration + GRID_STEP_MINUTES > maxDuration}
          onClick={() => onChange(duration + GRID_STEP_MINUTES)}
        >
          + 15 Min
        </button>
      </div>
    </div>
  );
}
