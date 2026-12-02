// Lernpaket-Sheet: umbenennen, Zeit schaetzen, Stand (offen/angefangen/geschafft), Einplanen
// mit Woche + Tag + Uhrzeit, Verschieben, „Zurueck zu Noch einzuplanen“, Loeschen (mit
// Rueckfrage bei Eingeplantem). Im Tab „Arbeiten“ und beim Antippen eines Lernpaket-Blocks.
// Nach „geschafft“ freiwillig die Selbsteinschaetzung; nach 😕/😐 nur ein ANGEBOT fuer eine
// weitere Lerneinheit (oeffnet ein leeres Formular, es wird nie etwas automatisch angelegt).

import { useEffect, useRef, useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/homework.css';
import '../../../styles/exams.css';
import type { CalendarEvent, IsoDate, PackageStatus, Rating } from '../../../types';
import { WEEKDAYS_LONG, addDaysIso, formatDayMonth } from '../../calendar/components/format';
import { formatWeekTitle } from '../../calendar/components/WeekHeader';
import { minutesToTime, mondayOf, timeToMinutes, weekDates, type DayBounds } from '../../calendar/logic';
import { Sheet } from '../../calendar/ui/Sheet';
import { DayPicker, TimeStepper } from '../../calendar/ui/controls';
import { AnimatedCheck } from '../../homework/components/AnimatedCheck';
import { StatusMark } from '../../homework/components/StatusMark';
import { TimeEstimatePicker } from '../../homework/components/TimeEstimatePicker';
import { subjectStyle } from '../../homework/components/subjectColor';
import { ESTIMATE_MESSAGES } from '../../homework/logic';
import { SelfAssessmentCard } from '../components/SelfAssessmentCard';
import type { SelfAssessmentValue } from '../components/types';
import { EXAM_PACKAGE_LIMITS, examWhenLine, effectiveTime } from '../logic';
import type { ExamPackageFlow } from '../state/flow';
import { mondaysBetween, type ExamPackageInfo } from '../state/view';

const STATUSES: { value: PackageStatus; label: string }[] = [
  { value: 'offen', label: 'offen' },
  { value: 'angefangen', label: 'angefangen' },
  { value: 'geschafft', label: 'geschafft' },
];

const DEFAULT_START_MIN = 15 * 60;

export interface ExamPackageSheetProps {
  info: ExamPackageInfo;
  /** Kalendereintrag des Lernpakets (null = noch einzuplanen). */
  event: CalendarEvent | null;
  bounds: DayBounds;
  todayIso: IsoDate;
  flow: ExamPackageFlow;
  /** Woche, die zum Einplanen zuerst gezeigt wird (z. B. die Woche im Kalender). */
  preferredMonday?: IsoDate | null;
  /** Angebot „noch eine Lerneinheit“ angenommen: leeres Formular fuer diese Arbeit oeffnen. */
  onFollowUp?: () => void;
  intro?: string;
  /** Kurze Rueckmeldung, nachdem das Sheet sich selbst geschlossen hat (z. B. nach dem Loeschen). */
  onNotice?: (message: string) => void;
  onClose: () => void;
}

function weekRange(info: ExamPackageInfo, event: CalendarEvent | null, todayIso: IsoDate): IsoDate[] {
  const todayMonday = mondayOf(todayIso) ?? todayIso;
  const examMonday = mondayOf(info.exam.date) ?? todayMonday;
  const eventMonday = event ? mondayOf(event.date) : null;
  const candidates = [todayMonday, examMonday, ...(eventMonday ? [eventMonday] : [])].sort();
  const from = candidates[0] ?? todayMonday;
  const to = candidates[candidates.length - 1] ?? todayMonday;
  return mondaysBetween(from, to, addDaysIso);
}

export function ExamPackageSheet({ info, event, bounds, todayIso, flow, preferredMonday, onFollowUp, intro, onNotice, onClose }: ExamPackageSheetProps) {
  const { pkg, exam, minutes } = info;
  const weeks = weekRange(info, event, todayIso);
  const pickInitialWeek = (): IsoDate => {
    if (event) return mondayOf(event.date) ?? weeks[0]!;
    if (preferredMonday && weeks.includes(preferredMonday)) return preferredMonday;
    const t = mondayOf(todayIso);
    return t && weeks.includes(t) ? t : weeks[0]!;
  };
  const [monday, setMonday] = useState<IsoDate>(pickInitialWeek);
  const dates = weekDates(monday).slice(0, 5);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [animateCheck, setAnimateCheck] = useState(false);
  const [titleDraft, setTitleDraft] = useState(pkg.title);
  const [assessing, setAssessing] = useState(false);
  const [assessValue, setAssessValue] = useState<SelfAssessmentValue | null>(null);
  const [offer, setOffer] = useState(false);
  const firstFree = (d: readonly IsoDate[]) => d.find((x) => x >= todayIso && x <= exam.date) ?? d[0] ?? todayIso;
  const [draftDate, setDraftDate] = useState<IsoDate>(() => firstFree(dates));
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
    if (busy) return null;
    setBusy(true);
    try {
      const r = await work();
      if (alive.current) setMessage(r.message);
      return r;
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const setStatus = async (status: PackageStatus) => {
    if (status === pkg.status) return;
    setAnimateCheck(status === 'geschafft');
    const r = await runFlow(() => flow.setStatus(info, status));
    if (!alive.current || !r?.ok) return;
    setAssessing(status === 'geschafft');
    setAssessValue(null);
    setOffer(false);
  };

  const assess = async (value: SelfAssessmentValue) => {
    setAssessValue(value);
    const r = await flow.selfAssessment(info, value as Rating);
    if (!alive.current) return;
    setOffer(r.ok && r.offer !== null);
    if (!r.ok) setMessage(r.message);
    else if (!r.offer) setMessage('Danke! Deine Einschätzung ist gespeichert.');
  };

  const changeWeek = (next: IsoDate) => {
    setMonday(next);
    if (!event) setDraftDate(firstFree(weekDates(next).slice(0, 5)));
  };

  const weekIndex = weeks.indexOf(monday);
  const start = event ? timeToMinutes(event.startTime) : draftStart;
  const eventDay = event ? weekDates(mondayOf(event.date) ?? monday).indexOf(event.date) : -1;
  const examTime = effectiveTime(exam);
  const trimmedTitle = titleDraft.trim();

  const weekSwitch = weeks.length > 1 && (
    <div className="exam-weekpick" role="group" aria-label="Woche wählen">
      <button
        type="button"
        className="exam-weekpick__btn"
        aria-label="Woche davor"
        disabled={weekIndex <= 0}
        onClick={() => changeWeek(weeks[weekIndex - 1] ?? monday)}
      >
        ‹
      </button>
      <span className="exam-weekpick__title" aria-live="polite">
        {formatWeekTitle(monday)}
      </span>
      <button
        type="button"
        className="exam-weekpick__btn"
        aria-label="Woche danach"
        disabled={weekIndex >= weeks.length - 1}
        onClick={() => changeWeek(weeks[weekIndex + 1] ?? monday)}
      >
        ›
      </button>
    </div>
  );

  return (
    <Sheet
      name="exam-package"
      onClose={onClose}
      title={
        <span className="pkg-sheet__title" style={subjectStyle(info.colorVar)}>
          <span className="pkg-sheet__swatch" aria-hidden="true" />
          {pkg.title}
        </span>
      }
    >
      {intro && <p className="sheet__intro">{intro}</p>}
      <p className="pkg-sheet__task" data-exam-line="">
        <span aria-hidden="true">📝 </span>
        Für die Arbeit „{exam.title}“ · {examWhenLine(exam.date, examTime, todayIso)}
      </p>

      <div className="exam-rename">
        <label className="field__label" htmlFor={`name-${pkg.id}`}>
          Name des Lernpakets
        </label>
        <div className="exam-rename__row">
          <input
            id={`name-${pkg.id}`}
            className="onb-input"
            type="text"
            value={titleDraft}
            maxLength={EXAM_PACKAGE_LIMITS.title}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setTitleDraft(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            data-action="rename"
            disabled={busy || trimmedTitle === '' || trimmedTitle === pkg.title}
            onClick={() => void runFlow(() => flow.rename(info, titleDraft))}
          >
            Umbenennen
          </button>
        </div>
      </div>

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
                onClick={() => void setStatus(s.value)}
              >
                {s.value === 'geschafft' && on ? <AnimatedCheck checked size={28} animate={animateCheck} /> : <StatusMark status={s.value} size={24} />}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {assessing && pkg.status === 'geschafft' && (
        <div data-self-assessment="">
          <SelfAssessmentCard
            value={assessValue}
            onChange={(v) => void assess(v)}
            onSkip={() => {
              setAssessing(false);
              setOffer(false);
            }}
            offerFollowUp={offer}
            onAcceptFollowUp={() => {
              setAssessing(false);
              onFollowUp?.();
            }}
            onDeclineFollowUp={() => {
              setAssessing(false);
              setOffer(false);
            }}
          />
        </div>
      )}

      <TimeEstimatePicker value={minutes} onChange={(m) => void runFlow(() => flow.setMinutes(info, m))} />

      <section className="pkg-sheet__plan" aria-label="Im Kalender">
        {event ? (
          <>
            <p className="sheet__summary" data-summary="">
              <span aria-hidden="true">🗓️ </span>
              Eingeplant: {eventDay >= 0 && eventDay <= 4 ? WEEKDAYS_LONG[eventDay] : ''} {formatDayMonth(event.date)} · {event.startTime} – {event.endTime}
            </p>
            {weekSwitch}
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
                {weekSwitch}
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
        <button
          type="button"
          className="btn btn--quiet"
          data-action="delete"
          onClick={async () => {
            const r = await runFlow(() => flow.remove(info));
            if (!r?.ok) return;
            if (r.message) onNotice?.(r.message);
            onClose();
          }}
        >
          🗑 Lernpaket löschen
        </button>
        <button type="button" className="btn btn--primary" data-action="done" onClick={onClose}>
          ✓ Fertig
        </button>
      </div>
    </Sheet>
  );
}
