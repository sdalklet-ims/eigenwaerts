// Tab „Heute“ (Produktkonzept §15–§17): ein Tag mit Gestern/Heute/Morgen, Zeitleiste mit
// Hort-Verschachtelung, Abhaken (kurzes grünes Häkchen), sachlicher Fortschritt, Hinweise auf
// Klassenarbeiten ohne erfundene Uhrzeit, „Noch offene Aufgaben“ mit drei Wegen (nichts
// automatisch) und die freiwillige Tagesreflexion (angeboten, nie erzwungen).
// Planungsschritte (Verschieben, Zurücklegen) laufen über den gemeinsamen Kalender-Controller
// und sind rückgängig zu machen; Status und Reflexion werden nur gespeichert.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/planner.css';
import '../../styles/homework.css';
import '../../styles/exams.css';
import '../../styles/daily.css';
import type { Id, IsoDate, PackageStatus, TimeOfDay } from '../../types';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { addDays } from '../../utils/dates';
import { ChoiceDialog, type ChoiceSpec } from '../calendar/ui/Sheet';
import { useWeekCalendar } from '../calendar/useWeekCalendar';
import { ExamDayHint } from '../exams/components/ExamDayHint';
import { examActions } from '../exams/state/actions';
import { examPackageFlow } from '../exams/state/flow';
import { ExamPackageSheet } from '../exams/ui/ExamPackageSheet';
import { homeworkActions } from '../homework/state/actions';
import { packageFlow } from '../homework/state/flow';
import { PackageSheet } from '../homework/ui/PackageSheet';
import { Greeting } from '../profile/ui/Greeting';
import {
  DayHeader,
  DayProgress,
  DayTimeline,
  OpenItemsPanel,
  ReflectionInvite,
  ReflectionSummaryCard,
} from './components';
import {
  DAILY_REFLECTION_ORDER,
  DAILY_REFLECTION_TEXTS,
  DAY_VIEW_TEXTS,
  OPEN_ITEMS_TEXTS,
  OPEN_ITEM_OPTIONS,
  OPEN_ITEM_QUESTION,
  REFLECTION_OFFER_TEXTS,
  formatDayTitle,
  type ItemRef,
} from './logic';
import { dismissReflectionOffer, saveDailyReflection } from './services';
import { openItemView, parseItemKey, progressViews, summaryItems, timelineViews } from './state/view';
import { DailyReflectionFlow, type SaveResult } from './ui/DailyReflectionFlow';
import { RescheduleSheet } from './ui/RescheduleSheet';
import { useDay, useNow } from './useDay';

const TOAST_MS = 6000;

type SheetState =
  | { type: 'edit'; ref: ItemRef; intro?: string }
  | { type: 'reschedule'; ref: ItemRef; mode: 'neue-zeit' | 'anderer-tag' }
  | null;

type Toast = { text: string; key: number; undo?: boolean };

const MOVE_INTRO = 'Wähle einen anderen Tag oder eine neue Uhrzeit.';

export function DailyScreen() {
  const db = useDatabase();
  const { state, controller } = useWeekCalendar();
  const now = useNow();
  const [date, setDate] = useState<IsoDate>(now.date);
  const { status, data, reload } = useDay(db, date, now, state.revision);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [reflecting, setReflecting] = useState<{ startAt: number } | null>(null);
  const [choice, setChoice] = useState<{ spec: ChoiceSpec; resolve: (v: string) => void } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);

  // Tagwechsel (z. B. nach Mitternacht): wer „heute“ ansah, sieht wieder heute.
  const shownToday = useRef(now.date);
  useEffect(() => {
    if (shownToday.current === now.date) return;
    setDate((d) => (d === shownToday.current ? now.date : d));
    shownToday.current = now.date;
  }, [now.date]);

  // Anderer Tag: eine angefangene Reflexion schliesst (Antworten sind schon gespeichert).
  useEffect(() => {
    setReflecting(null);
    setSheet(null);
  }, [date]);

  const showToast = useCallback((text: string, undo = false) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ text, key: Date.now(), ...(undo ? { undo } : {}) });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const ask = useCallback((spec: ChoiceSpec) => new Promise<string>((resolve) => setChoice({ spec, resolve })), []);
  const hwActions = useMemo(() => homeworkActions(db, controller), [db, controller]);
  const hwFlow = useMemo(() => packageFlow(hwActions, ask), [hwActions, ask]);
  const exActions = useMemo(() => examActions(db, controller), [db, controller]);
  const exFlow = useMemo(() => examPackageFlow(exActions, ask), [exActions, ask]);

  // ------------------------------------------------------------ Rueckgaengig
  const undo = async () => {
    setToast(null);
    const r = await controller.undoStep();
    if (r?.ok) showToast(`↶ Rückgängig: ${r.label}`);
    else if (r) showToast(r.message);
  };
  const redo = async () => {
    const r = await controller.redoStep();
    if (r?.ok) showToast(`↷ Wiederholt: ${r.label}`);
    else if (r) showToast(r.message);
  };

  // ------------------------------------------------------------ Pakete
  const hwInfo = (ref: ItemRef) => (ref.type === 'assignmentPackage' ? data?.hw.get(ref.id) ?? null : null);
  const exInfo = (ref: ItemRef) => (ref.type === 'examLearningPackage' ? data?.ex.get(ref.id) ?? null : null);

  const toggleDone = async (key: string) => {
    const ref = parseItemKey(key);
    const pkg = ref ? data?.day.packages.find((p) => p.ref.type === ref.type && p.ref.id === ref.id) : undefined;
    if (!ref || !pkg) return;
    // Abhaken ist jederzeit umkehrbar; zurueck heisst wieder „offen“.
    const next: PackageStatus = pkg.status === 'geschafft' ? 'offen' : 'geschafft';
    const hw = hwInfo(ref);
    const ex = exInfo(ref);
    const r = hw ? await hwFlow.setStatus(hw, next) : ex ? await exFlow.setStatus(ex, next) : { ok: false, message: 'Dieses Paket gibt es nicht mehr.' };
    if (!r.ok && r.message) showToast(r.message);
  };

  const openEdit = (key: string, intro?: string) => {
    const ref = parseItemKey(key);
    if (ref) setSheet({ type: 'edit', ref, ...(intro ? { intro } : {}) });
  };

  const reschedule = async (ref: ItemRef, day: IsoDate, startTime: TimeOfDay) => {
    const hw = hwInfo(ref);
    const ex = exInfo(ref);
    const r = hw ? await hwFlow.schedule(hw, day, startTime) : ex ? await exFlow.schedule(ex, day, startTime) : { ok: false, message: 'Dieses Paket gibt es nicht mehr.' };
    if (r.ok) {
      const title = hw?.title ?? ex?.title ?? '';
      showToast(`„${title}“ liegt jetzt am ${formatDayTitle(day)} um ${startTime} Uhr.`, true);
    }
    return r;
  };

  const backToTray = async (key: string) => {
    const ref = parseItemKey(key);
    if (!ref) return;
    const hw = hwInfo(ref);
    const ex = exInfo(ref);
    const r = hw ? await hwFlow.unschedule(hw) : ex ? await exFlow.unschedule(ex) : { ok: false, message: 'Dieses Paket gibt es nicht mehr.' };
    if (r.message) showToast(r.message, r.ok);
  };

  const estimate = async (ref: ItemRef, minutes: number) => {
    const hw = hwInfo(ref);
    const ex = exInfo(ref);
    const r = hw ? await hwFlow.setMinutes(hw, minutes) : ex ? await exFlow.setMinutes(ex, minutes) : { ok: false, message: null };
    // Die Schaetzung ist da: das Sheet zeigt jetzt Tag und Beginn (keine Extra-Meldung noetig).
    return r.ok ? { ok: true, message: null } : r;
  };

  // ------------------------------------------------------------ Reflexion
  const saveReflection = async (patch: Parameters<typeof saveDailyReflection>[2]): Promise<SaveResult> => {
    const r = await saveDailyReflection(db, date, patch);
    return r.ok ? { ok: true, reflection: r.reflection } : { ok: false, message: r.message };
  };

  const closeReflection = ({ finished, savedAny }: { finished: boolean; savedAny: boolean }) => {
    setReflecting(null);
    reload();
    if (finished) showToast(savedAny ? DAILY_REFLECTION_TEXTS.done : DAILY_REFLECTION_TEXTS.allSkipped);
  };

  const notNow = async () => {
    await dismissReflectionOffer(db, date);
    reload();
  };

  // ------------------------------------------------------------ Ansicht
  const day = data?.day ?? null;
  const isToday = day ? day.isToday : date === now.date;
  const items = useMemo(() => (day ? timelineViews(day.timeline) : []), [day]);
  const progress = useMemo(() => (day ? progressViews(day.progress.lines) : []), [day]);
  const open = day?.open;
  const openItems = useMemo(() => (open ? [...open.required, ...open.optional].map(openItemView) : []), [open]);
  const learningItems = useMemo(() => (open ? open.learning.map(openItemView) : []), [open]);
  const summary = useMemo(() => (day ? summaryItems(day.reflection, day.questions.length ? day.questions : DAILY_REFLECTION_ORDER) : []), [day]);

  const edit = sheet?.type === 'edit' ? sheet : null;
  const editHw = edit ? hwInfo(edit.ref) : null;
  const editEx = edit ? exInfo(edit.ref) : null;
  const editEvent = (id: Id | null | undefined) => (id ? data?.events.get(id) ?? null : null);
  const move = sheet?.type === 'reschedule' ? sheet : null;
  const moveInfo = move ? hwInfo(move.ref) ?? exInfo(move.ref) : null;

  return (
    <section className="daily-screen" aria-labelledby="daily-title" data-daily="" data-status={status} data-date={date}>
      <h1 id="daily-title" className="visually-hidden">
        Heute
      </h1>
      <div className="daily-screen__top">
        <Greeting kontext="heute" />
        <div className="daily-screen__tools" role="toolbar" aria-label="Heute">
          <button
            type="button"
            className="tool-btn"
            disabled={!state.canUndo}
            aria-label={state.undoLabel ? `Rückgängig: ${state.undoLabel}` : 'Rückgängig'}
            data-action="undo"
            onClick={() => void undo()}
          >
            <span aria-hidden="true">↶</span> Rückgängig
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!state.canRedo}
            aria-label={state.redoLabel ? `Wiederholen: ${state.redoLabel}` : 'Wiederholen'}
            data-action="redo"
            onClick={() => void redo()}
          >
            <span aria-hidden="true">↷</span> Wiederholen
          </button>
        </div>
      </div>

      <DayHeader
        dateLabel={formatDayTitle(date)}
        isToday={isToday}
        onPrevious={() => setDate((d) => addDays(d, -1) ?? d)}
        onToday={() => setDate(now.date)}
        onNext={() => setDate((d) => addDays(d, 1) ?? d)}
      />

      {status === 'error' && (
        <p className="daily-screen__note" role="alert">
          Dieser Tag konnte gerade nicht geladen werden. Lade die Seite bitte noch einmal neu.
        </p>
      )}
      {status === 'loading' && !day && (
        <p className="daily-screen__note" role="status">
          Einen Moment …
        </p>
      )}

      {day && reflecting && (
        <DailyReflectionFlow
          key={`${day.date}-${reflecting.startAt}`}
          questions={day.questions}
          reflection={day.reflection}
          startAt={reflecting.startAt}
          onSave={saveReflection}
          onClose={closeReflection}
        />
      )}

      {day && !reflecting && (
        <>
          {day.offer.offered && (
            <div data-reflection-invite="">
              <ReflectionInvite
                question={REFLECTION_OFFER_TEXTS.text}
                acceptLabel={REFLECTION_OFFER_TEXTS.accept}
                declineLabel={REFLECTION_OFFER_TEXTS.dismiss}
                onAccept={() => setReflecting({ startAt: 0 })}
                onDecline={() => void notNow()}
              />
            </div>
          )}

          {day.examHints.length > 0 && (
            <section className="daily-exams" aria-label="Klassenarbeiten an diesem Tag" data-exam-hints="">
              {day.examHints.map((ex) => (
                <p key={ex.examId} className="daily-exams__row" data-exam-hint={ex.examId}>
                  <ExamDayHint title={ex.title} />
                  <span className="daily-exams__time">{DAY_VIEW_TEXTS.examTimeUnknown}</span>
                </p>
              ))}
            </section>
          )}

          <div className="daily-screen__timeline" data-timeline="">
            <DayTimeline
              items={items}
              weekend={day.isWeekend}
              emptyText={day.emptyText ?? DAY_VIEW_TEXTS.emptyWeekday}
              onToggleDone={(id) => void toggleDone(id)}
              onEditItem={(id) => openEdit(id)}
              onMoveItem={(id) => openEdit(id, MOVE_INTRO)}
            />
          </div>

          {progress.length > 0 && (
            <div data-day-progress="">
              <DayProgress lines={progress} />
            </div>
          )}

          {day.reflection && summary.length > 0 ? (
            <div className="daily-screen__summary" data-reflection-summary="">
              <ReflectionSummaryCard
                dateLabel={day.title}
                items={summary}
                editLabel={REFLECTION_OFFER_TEXTS.edit}
                onEdit={() => setReflecting({ startAt: 0 })}
              />
              {day.plannedActual.lines.length > 0 && day.plannedActual.actualMinutes !== null && (
                <div className="daily-plan-actual" data-planned-actual="">
                  {day.plannedActual.lines.map((l) => (
                    <p key={l} className="daily-plan-actual__line">
                      {l}
                    </p>
                  ))}
                  <p className="daily-plan-actual__note">{day.plannedActual.note}</p>
                </div>
              )}
            </div>
          ) : (
            day.offer.manualAvailable &&
            !day.offer.offered && (
              <div className="daily-screen__reflect-entry">
                <button type="button" className="tool-btn" data-action="reflect" onClick={() => setReflecting({ startAt: 0 })}>
                  <span aria-hidden="true">💭</span> {REFLECTION_OFFER_TEXTS.manual}
                </button>
              </div>
            )
          )}

          {day.isToday && open && (
            <OpenItemsPanel
              items={openItems}
              learningItems={learningItems}
              title={OPEN_ITEMS_TEXTS.title}
              optionalTitle={OPEN_ITEMS_TEXTS.optional}
              optionalHint={OPEN_ITEMS_TEXTS.optionalHint}
              learningTitle={OPEN_ITEMS_TEXTS.learning}
              question={OPEN_ITEM_QUESTION}
              labels={{
                newTime: OPEN_ITEM_OPTIONS.neueZeit.label,
                otherDay: OPEN_ITEM_OPTIONS.andererTag.label,
                back: OPEN_ITEM_OPTIONS.zurueck.label,
              }}
              onNewTime={(key) => {
                const ref = parseItemKey(key);
                if (ref) setSheet({ type: 'reschedule', ref, mode: 'neue-zeit' });
              }}
              onMoveToOtherDay={(key) => {
                const ref = parseItemKey(key);
                if (ref) setSheet({ type: 'reschedule', ref, mode: 'anderer-tag' });
              }}
              onReturnToUnplanned={(key) => void backToTray(key)}
            />
          )}
        </>
      )}

      {toast && (
        <div className="toast" key={toast.key} role="status" aria-live="polite" data-toast="">
          <span>{toast.text}</span>
          {toast.undo && state.canUndo && (
            <button type="button" className="toast__action" data-action="toast-undo" onClick={() => void undo()}>
              ↶ Rückgängig
            </button>
          )}
          <button type="button" className="toast__close" aria-label="Hinweis schließen" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      {edit && editHw && (
        <PackageSheet
          key={`hw-${editHw.pkg.id}-${edit.intro ?? ''}`}
          info={editHw}
          event={editEvent(editHw.pkg.calendarEventId)}
          bounds={state.bounds}
          todayIso={now.date}
          flow={hwFlow}
          {...(edit.intro ? { intro: edit.intro } : {})}
          onClose={() => setSheet(null)}
        />
      )}

      {edit && editEx && (
        <ExamPackageSheet
          key={`ex-${editEx.pkg.id}-${edit.intro ?? ''}`}
          info={editEx}
          event={editEvent(editEx.pkg.calendarEventId)}
          bounds={state.bounds}
          todayIso={now.date}
          flow={exFlow}
          {...(edit.intro ? { intro: edit.intro } : {})}
          onNotice={(m) => showToast(m)}
          onClose={() => setSheet(null)}
        />
      )}

      {move && moveInfo && (
        <RescheduleSheet
          key={`${move.ref.type}-${move.ref.id}-${move.mode}`}
          title={moveInfo.title}
          colorVar={moveInfo.colorVar}
          mode={move.mode}
          minutes={moveInfo.minutes}
          bounds={state.bounds}
          now={now}
          onEstimate={(m) => estimate(move.ref, m)}
          onSubmit={(d, t) => reschedule(move.ref, d, t)}
          onClose={() => setSheet(null)}
        />
      )}

      {choice && (
        <ChoiceDialog
          spec={choice.spec}
          onAnswer={(v) => {
            choice.resolve(v);
            setChoice(null);
          }}
        />
      )}
    </section>
  );
}
