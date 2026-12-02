// Paket-Sheet: Status, Zeitschaetzung und Einplanen (Tag + Uhrzeit) – im Aufgaben-Tab und
// beim Antippen eines Paket-Blocks im Kalender. Jede Taste wirkt sofort; Planungsschritte
// sind rueckgaengig zu machen. Die Dauer eines Paket-Blocks ist immer die Schaetzung.

import { useEffect, useRef, useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/homework.css';
import type { CalendarEvent, IsoDate, PackageStatus } from '../../../types';
import { mondayOfWeek } from '../../../utils/dates';
import { WEEKDAYS_LONG } from '../../calendar/components/format';
import { minutesToTime, timeToMinutes, weekDates, type DayBounds } from '../../calendar/logic';
import { mondayOf } from '../../calendar/logic';
import { Sheet } from '../../calendar/ui/Sheet';
import { DayPicker, TimeStepper } from '../../calendar/ui/controls';
import { AnimatedCheck } from '../components/AnimatedCheck';
import { StatusMark } from '../components/StatusMark';
import { TimeEstimatePicker } from '../components/TimeEstimatePicker';
import { subjectStyle } from '../components/subjectColor';
import { ESTIMATE_MESSAGES } from '../logic';
import type { PackageFlow } from '../state/flow';
import type { PackageInfo } from '../state/view';

const STATUSES: { value: PackageStatus; label: string }[] = [
  { value: 'offen', label: 'offen' },
  { value: 'angefangen', label: 'angefangen' },
  { value: 'geschafft', label: 'geschafft' },
];

const DEFAULT_START_MIN = 15 * 60;

export interface PackageSheetProps {
  info: PackageInfo;
  /** Kalendereintrag des Pakets (null = noch einzuplanen). */
  event: CalendarEvent | null;
  bounds: DayBounds;
  todayIso: IsoDate;
  flow: PackageFlow;
  /** Einleitung, z. B. nach einer Hort-Aenderung. */
  intro?: string;
  doneLabel?: string;
  onClose: () => void;
}

function datesFor(info: PackageInfo, event: CalendarEvent | null): IsoDate[] {
  const monday = event ? mondayOf(event.date) : mondayOfWeek(info.pkg.weekId);
  return monday ? weekDates(monday).slice(0, 5) : [];
}

export function PackageSheet({ info, event, bounds, todayIso, flow, intro, doneLabel = 'Fertig', onClose }: PackageSheetProps) {
  const { pkg, assignment, minutes } = info;
  const dates = datesFor(info, event);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Häkchen nur zeichnen, wenn hier gerade abgehakt wurde (nicht beim Öffnen).
  const [animateCheck, setAnimateCheck] = useState(false);
  const [draftDate, setDraftDate] = useState<IsoDate>(() => (dates.includes(todayIso) ? todayIso : (dates[0] ?? todayIso)));
  const duration = minutes ?? 15;
  const latest = Math.max(bounds.startMinutes, bounds.endMinutes - duration);
  const [draftStart, setDraftStart] = useState(() => Math.min(Math.max(DEFAULT_START_MIN, bounds.startMinutes), latest));
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const runFlow = async (work: () => Promise<{ ok: boolean; message: string | null }>) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await work();
      if (alive.current) setMessage(r.message);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const setStatus = (status: PackageStatus) => {
    if (status === pkg.status) return;
    setAnimateCheck(status === 'geschafft');
    void runFlow(() => flow.setStatus(info, status));
  };

  const start = event ? timeToMinutes(event.startTime) : draftStart;
  const dayIndex = event ? dates.indexOf(event.date) : -1;

  return (
    <Sheet
      name="package"
      onClose={onClose}
      title={
        <span className="pkg-sheet__title" style={subjectStyle(info.colorVar)}>
          <span className="pkg-sheet__swatch" aria-hidden="true" />
          {info.title}
        </span>
      }
    >
      {intro && <p className="sheet__intro">{intro}</p>}
      <p className="pkg-sheet__task">
        {assignment.description || assignment.material || assignment.subject}
        <span className="pkg-sheet__kind">{pkg.required ? ' · Pflicht' : ' · freiwillig'}</span>
      </p>

      <fieldset className="field">
        <legend className="field__label">Wie weit bist du?</legend>
        <div className="pkg-status" role="group" aria-label="Stand">
          {STATUSES.map((s) => {
            const on = pkg.status === s.value;
            return (
              <button
                key={s.value}
                type="button"
                className="pkg-status__btn"
                aria-pressed={on}
                data-status={s.value}
                onClick={() => setStatus(s.value)}
              >
                {s.value === 'geschafft' && on ? (
                  <AnimatedCheck checked size={28} animate={animateCheck} />
                ) : (
                  <StatusMark status={s.value} size={24} />
                )}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <TimeEstimatePicker value={minutes} onChange={(m) => void runFlow(() => flow.setMinutes(info, m))} />

      <section className="pkg-sheet__plan" aria-label="Im Kalender">
        {event ? (
          <>
            <p className="sheet__summary" data-summary="">
              <span aria-hidden="true">🗓️ </span>
              Eingeplant: {dayIndex >= 0 ? WEEKDAYS_LONG[dayIndex] : event.date} · {event.startTime} – {event.endTime}
            </p>
            <DayPicker
              dates={dates}
              value={event.date}
              label="Anderer Tag"
              onChange={(date) => void runFlow(() => flow.move(info, date, event.startTime))}
            />
            <TimeStepper
              name="beginn"
              label="Beginn"
              minutes={start}
              min={bounds.startMinutes}
              max={latest}
              onChange={(m) => void runFlow(() => flow.move(info, event.date, minutesToTime(m)))}
            />
            <p className="pkg-sheet__note">Die Dauer ist deine Schätzung. Du änderst sie oben.</p>
            <button type="button" className="btn" data-action="unschedule" onClick={() => void runFlow(() => flow.unschedule(info))}>
              ↩ Zurück zu „Noch einzuplanen“
            </button>
          </>
        ) : (
          <>
            {minutes === null ? (
              <p className="pkg-sheet__note pkg-sheet__note--todo">
                <span aria-hidden="true">⏱ </span>
                {ESTIMATE_MESSAGES.needed}
              </p>
            ) : (
              <>
                <DayPicker dates={dates} value={draftDate} onChange={setDraftDate} />
                <TimeStepper name="beginn" label="Beginn" minutes={draftStart} min={bounds.startMinutes} max={latest} onChange={setDraftStart} />
              </>
            )}
            <button
              type="button"
              className="btn btn--primary"
              data-action="schedule"
              disabled={minutes === null || busy}
              onClick={() => void runFlow(() => flow.schedule(info, draftDate, minutesToTime(draftStart)))}
            >
              🗓️ In den Kalender
            </button>
          </>
        )}
      </section>

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        <button type="button" className="btn btn--primary" data-action="done" onClick={onClose}>
          ✓ {doneLabel}
        </button>
      </div>
    </Sheet>
  );
}
