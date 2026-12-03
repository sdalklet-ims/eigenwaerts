// Neuer Zeitpunkt bzw. anderer Tag fuer ein offenes Paket (Hausaufgabe oder Lernpaket).
// Das Kind waehlt Tag und Beginn selbst; nichts wird automatisch umgeplant. Das Speichern
// laeuft ueber die Paket-Ablaeufe (Kalender-Controller), ist also rueckgaengig zu machen.
// Fehlt noch die Zeitschaetzung, wird sie zuerst erfragt (wie im Paket-Sheet).

import { useEffect, useRef, useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/homework.css';
import '../../../styles/daily.css';
import type { IsoDate, TimeOfDay } from '../../../types';
import { addDays, parseIsoDate } from '../../../utils/dates';
import { formatDayMonth } from '../../calendar/components/format';
import { GRID_STEP_MINUTES, minutesToTime, timeToMinutes, type DayBounds } from '../../calendar/logic';
import { Sheet } from '../../calendar/ui/Sheet';
import { TimeStepper } from '../../calendar/ui/controls';
import { TimeEstimatePicker } from '../../homework/components/TimeEstimatePicker';
import { subjectStyle } from '../../homework/components/subjectColor';
import { ESTIMATE_MESSAGES } from '../../homework/logic';
import type { DayMoment } from '../logic';

const WEEKDAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const WEEKDAY_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'] as const;
const DEFAULT_START_MIN = 15 * 60;
const SCHOOL_DAYS = 5;

/** Die naechsten Schultage ab heute (Mo–Fr; das Wochenraster zeigt nur diese). */
export function upcomingSchoolDays(today: IsoDate, count = SCHOOL_DAYS): IsoDate[] {
  const out: IsoDate[] = [];
  let d: IsoDate | null = today;
  for (let i = 0; d && out.length < count && i < 14; i++) {
    const day = parseIsoDate(d)?.getUTCDay();
    if (day !== undefined && day !== 0 && day !== 6) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export interface RescheduleSheetProps {
  title: string;
  colorVar: string;
  /** 'neue-zeit': heute vorgewaehlt; 'anderer-tag': der naechste Schultag nach heute. */
  mode: 'neue-zeit' | 'anderer-tag';
  /** Zeitschaetzung (Dauer des Blocks); null = noch nicht geschaetzt. */
  minutes: number | null;
  bounds: DayBounds;
  now: DayMoment;
  onEstimate: (minutes: number) => Promise<{ ok: boolean; message: string | null }>;
  /** Einplanen bzw. Verschieben. ok → Sheet schliesst. */
  onSubmit: (date: IsoDate, startTime: TimeOfDay) => Promise<{ ok: boolean; message: string | null }>;
  onClose: () => void;
}

export function RescheduleSheet({ title, colorVar, mode, minutes, bounds, now, onEstimate, onSubmit, onClose }: RescheduleSheetProps) {
  const dates = upcomingSchoolDays(now.date);
  const initialDate = (): IsoDate => {
    if (mode === 'neue-zeit') return dates[0] ?? now.date;
    return dates.find((d) => d > now.date) ?? dates[0] ?? now.date;
  };
  const [date, setDate] = useState<IsoDate>(initialDate);
  const duration = minutes ?? GRID_STEP_MINUTES;
  const latest = Math.max(bounds.startMinutes, bounds.endMinutes - duration);
  // Heute erst ab der naechsten Viertelstunde (eine vergangene Zeit waere gleich wieder offen).
  const nowMin = now.time ? Math.ceil(timeToMinutes(now.time) / GRID_STEP_MINUTES) * GRID_STEP_MINUTES : bounds.startMinutes;
  const earliest = date === now.date ? Math.min(latest, Math.max(bounds.startMinutes, nowMin)) : bounds.startMinutes;
  const [start, setStart] = useState(() => Math.min(Math.max(DEFAULT_START_MIN, earliest), latest));
  const shownStart = Math.min(Math.max(start, earliest), latest);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const run = async (work: () => Promise<{ ok: boolean; message: string | null }>, closeOnOk: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await work();
      if (!alive.current) return;
      setMessage(r.message);
      if (r.ok && closeOnOk) onClose();
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const dayLabel = (d: IsoDate) => {
    const wd = parseIsoDate(d)?.getUTCDay() ?? 1;
    return { short: d === now.date ? 'Heute' : WEEKDAY_SHORT[wd], long: `${WEEKDAY_LONG[wd]}, ${formatDayMonth(d)}` };
  };

  return (
    <Sheet
      name="reschedule"
      onClose={onClose}
      title={
        <span className="pkg-sheet__title" style={subjectStyle(colorVar)}>
          <span className="pkg-sheet__swatch" aria-hidden="true" />
          {title}
        </span>
      }
    >
      <p className="sheet__intro">{mode === 'neue-zeit' ? 'Wann möchtest du sie machen?' : 'An welchem Tag möchtest du sie machen?'}</p>

      {minutes === null ? (
        <>
          <p className="pkg-sheet__note pkg-sheet__note--todo">
            <span aria-hidden="true">⏱ </span>
            {ESTIMATE_MESSAGES.needed}
          </p>
          <TimeEstimatePicker value={null} onChange={(m) => void run(() => onEstimate(m), false)} />
        </>
      ) : (
        <>
          <fieldset className="field">
            <legend className="field__label">Tag</legend>
            <div className="daypick">
              {dates.map((d) => {
                const l = dayLabel(d);
                return (
                  <button
                    key={d}
                    type="button"
                    className="daypick__btn"
                    aria-pressed={d === date}
                    aria-label={l.long}
                    data-date={d}
                    onClick={() => setDate(d)}
                  >
                    <span className="daypick__day">{l.short}</span>
                    <span className="daypick__date">{formatDayMonth(d)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <TimeStepper name="beginn" label="Beginn" minutes={shownStart} min={earliest} max={latest} onChange={setStart} />
          <p className="pkg-sheet__note">
            Dauer: {duration} Min (deine Schätzung). Ende um {minutesToTime(shownStart + duration)} Uhr.
          </p>
        </>
      )}

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        <button type="button" className="btn" data-action="cancel" onClick={onClose}>
          Abbrechen
        </button>
        <button
          type="button"
          className="btn btn--primary"
          data-action="reschedule"
          disabled={minutes === null || busy}
          onClick={() => void run(() => onSubmit(date, minutesToTime(shownStart)), true)}
        >
          🗓️ Hierhin legen
        </button>
      </div>
    </Sheet>
  );
}
