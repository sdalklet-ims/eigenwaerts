// Tab „Aufgaben“: Pakete der Woche nach Fach, Pflicht und freiwillig getrennt.
// Schere (Trennstellen antippen), Paket-Sheet (Status, Schaetzung, Einplanen), eigene
// Aufgabe, lokaler JSON-Import, „Nach neuem Wochenplan schauen“, Konflikte.
// Alles wird sofort gespeichert; Planungsschritte sind rueckgaengig zu machen.

import { useCallback, useMemo, useRef, useState } from 'react';
import '../../styles/planner.css';
import '../../styles/homework.css';
import type { Id, ImportConflict, IsoDate } from '../../types';
import { Greeting } from '../profile/ui/Greeting';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { isoWeekIdOf, mondayOfWeek } from '../../utils/dates';
import { WeekHeader } from '../calendar/components';
import { addDaysIso } from '../calendar/components/format';
import { mondayOf } from '../calendar/logic';
import { localIsoDate } from '../calendar/state/controller';
import { ChoiceDialog, type ChoiceSpec } from '../calendar/ui/Sheet';
import { useWeekCalendar } from '../calendar/useWeekCalendar';
import { ConflictNotice, EmptyState, ProgressLine, SubjectGroup } from './components';
import { optionalText, remainingText, weekRequiredText } from './logic';
import { homeworkActions } from './state/actions';
import { useHomeworkWeek } from './state/data';
import { packageFlow } from './state/flow';
import { countsSymbol, progressSymbol } from './state/view';
import { ManualSheet } from './ui/ManualSheet';
import { PackageSheet } from './ui/PackageSheet';

const TOAST_MS = 4500;

type SheetState = { type: 'package'; packageId: Id } | { type: 'manual' } | null;

/** Konflikttext ohne technische Angaben (Wochen-ID, Revision). */
export function conflictDetail(conflict: Pick<ImportConflict, 'message'>): string {
  return conflict.message
    .replace(/\s*\(Revision \d+\)/g, '')
    .replace(/Im Wochenplan \d{4}-KW\d{2}/g, 'Im Wochenplan')
    .replace(/im Wochenplan \d{4}-KW\d{2}/g, 'im Wochenplan');
}

export function HomeworkScreen() {
  const db = useDatabase();
  const { state, controller } = useWeekCalendar();
  const [monday, setMonday] = useState<IsoDate>(() => controller.getState().monday);
  const weekId = isoWeekIdOf(monday);
  const { status, week } = useHomeworkWeek(db, weekId, state.revision);
  const [openSplit, setOpenSplit] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [choice, setChoice] = useState<{ spec: ChoiceSpec; resolve: (v: string) => void } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const showToast = useCallback((text: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ text, key: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const ask = useCallback((spec: ChoiceSpec) => new Promise<string>((resolve) => setChoice({ spec, resolve })), []);
  const actions = useMemo(() => homeworkActions(db, controller), [db, controller]);
  const flow = useMemo(() => packageFlow(actions, ask), [actions, ask]);

  // ----------------------------------------------------------------- Woche
  const goTo = (date: IsoDate | null) => {
    const m = date ? mondayOf(date) : null;
    if (m) setMonday(m);
  };

  // ----------------------------------------------------------------- Schere
  const toggleSplit = (taskId: string) =>
    setOpenSplit((list) => (list.includes(taskId) ? list.filter((x) => x !== taskId) : [...list, taskId]));
  const scissor = async (kind: 'cut' | 'merge', taskId: string, page: number) => {
    const r = await flow.scissor(kind, taskId, page);
    if (r.message) showToast(r.message);
  };

  // ------------------------------------------------------ Datei und Update
  const checkWeeks = async () => {
    if (checking) return;
    setChecking(true);
    setNotice('Ich schaue nach …');
    try {
      const r = await actions.checkWeeks();
      setNotice(r.message);
    } finally {
      setChecking(false);
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setNotice('Diese Datei konnte gerade nicht gelesen werden.');
      return;
    }
    const r = await actions.importFile(text);
    if (!r.ok) {
      setNotice(r.message);
      return;
    }
    const conflicts = r.conflicts.length
      ? r.conflicts.length === 1
        ? ' Eine Änderung wartet auf deine Entscheidung.'
        : ` ${r.conflicts.length} Änderungen warten auf deine Entscheidung.`
      : '';
    setNotice(`${r.message}${conflicts}`);
    if (r.weekId !== weekId) goTo(mondayOfWeek(r.weekId));
  };

  const resolve = async (conflict: ImportConflict, decision: 'uebernehmen' | 'beibehalten') => {
    const r = await actions.resolveConflict(conflict.id, decision);
    if (!r.ok) setNotice(r.message);
    else if (decision === 'beibehalten') setNotice('Deine Planung bleibt, wie sie ist.');
    else setNotice(r.report.message ?? 'Die Änderung ist übernommen. Deine Planung bleibt erhalten.');
  };

  // ------------------------------------------------------------ Rueckgaengig
  const undo = async () => {
    const r = await controller.undoStep();
    if (r?.ok) showToast(`↶ Rückgängig: ${r.label}`);
    else if (r) showToast(r.message);
  };
  const redo = async () => {
    const r = await controller.redoStep();
    if (r?.ok) showToast(`↷ Wiederholt: ${r.label}`);
    else if (r) showToast(r.message);
  };

  // ------------------------------------------------------------- Ansicht
  const taskConflicts = week.conflicts.filter((c) => c.kind === 'aufgabe-geaendert' || c.kind === 'aufgabe-entfernt');
  const requiredLine = weekRequiredText(week.progress);
  const optionalLine = optionalText(week.progress.optional);
  const subjects = useMemo(
    () => [...new Set([...week.info.values()].map((i) => i.subject?.name ?? i.assignment.subject))].sort((a, b) => a.localeCompare(b, 'de')),
    [week.info],
  );
  const sheetInfo = sheet?.type === 'package' ? week.info.get(sheet.packageId) ?? null : null;
  const sheetEvent = sheetInfo?.pkg.calendarEventId ? week.events.get(sheetInfo.pkg.calendarEventId) ?? null : null;

  return (
    <section className="hw-screen" aria-labelledby="hw-title" data-status={status}>
      <h1 id="hw-title" className="visually-hidden">
        Aufgaben
      </h1>
      <div className="hw-screen__top">
        <WeekHeader
          lead={<Greeting kontext="aufgaben" />}
          weekStartIso={monday}
          onPrevWeek={() => goTo(addDaysIso(monday, -7))}
          onThisWeek={() => goTo(localIsoDate())}
          onNextWeek={() => goTo(addDaysIso(monday, 7))}
        />
        <div className="hw-screen__tools" role="toolbar" aria-label="Aufgaben">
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
          <button type="button" className="tool-btn" data-action="check" disabled={checking} onClick={() => void checkWeeks()}>
            <span aria-hidden="true">🔄</span> Nach neuem Wochenplan schauen
          </button>
          <button type="button" className="tool-btn" data-action="file" onClick={() => fileInput.current?.click()}>
            <span aria-hidden="true">📄</span> Datei laden
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-file-input=""
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void importFile(file);
            }}
          />
          <button type="button" className="tool-btn tool-btn--primary" data-action="manual" onClick={() => setSheet({ type: 'manual' })}>
            <span aria-hidden="true">✏️</span> Eigene Aufgabe
          </button>
        </div>
      </div>

      <div className="hw-screen__scroll">
        {notice && (
          <div className="hw-notice" role="status" data-notice="">
            <span>💬 {notice}</span>
            <button type="button" className="toast__close" aria-label="Hinweis schließen" onClick={() => setNotice(null)}>
              ✕
            </button>
          </div>
        )}

        {taskConflicts.length > 0 && (
          <section className="hw-conflicts" aria-label="Änderungen im Wochenplan">
            {taskConflicts.map((c) => (
              <div key={c.id} data-conflict-id={c.id} data-conflict-target={c.targetId}>
                <ConflictNotice
                  detail={conflictDetail(c)}
                  onAccept={() => void resolve(c, 'uebernehmen')}
                  onKeep={() => void resolve(c, 'beibehalten')}
                />
              </div>
            ))}
          </section>
        )}
        {week.conflicts.some((c) => c.kind === 'pruefung-geaendert' || c.kind === 'pruefung-entfernt') && (
          <p className="hw-screen__note" data-exam-conflict-note="">
            Zu einer Klassenarbeit gibt es eine Änderung. Du findest sie unter „Arbeiten“.
          </p>
        )}
        {week.otherConflicts > 0 && taskConflicts.length === 0 && (
          <p className="hw-screen__note">
            {week.otherConflicts === 1
              ? 'In einer anderen Woche wartet eine Änderung auf dich.'
              : `In anderen Wochen warten ${week.otherConflicts} Änderungen auf dich.`}
          </p>
        )}

        {status === 'error' && (
          <p className="hw-screen__note" role="alert">
            Deine Aufgaben konnten gerade nicht geladen werden. Lade die Seite bitte noch einmal neu.
          </p>
        )}

        {status !== 'loading' && week.sections.length === 0 && status !== 'error' ? (
          <EmptyState />
        ) : (
          <>
            {(requiredLine || optionalLine) && (
              <div className="hw-screen__progress" data-progress="">
                {requiredLine && <ProgressLine text={requiredLine} status={progressSymbol(week.progress)} />}
                {optionalLine && <ProgressLine text={optionalLine} status={countsSymbol(week.progress.optional)} />}
              </div>
            )}
            {week.sections.map((section) => {
              const req = remainingText(section.subjectName, section.required);
              const opt = optionalText(section.optional);
              return (
                <SubjectGroup
                  key={section.key}
                  subject={section.subjectName}
                  subjectColorVar={section.colorVar}
                  subjectSymbol={section.symbol}
                  tasks={section.tasks}
                  openSplitIds={openSplit}
                  cutsByTask={section.cutsByTask}
                  disabledByTask={section.disabledByTask}
                  onToggleSplit={toggleSplit}
                  onCut={(taskId, page) => void scissor('cut', taskId, page)}
                  onJoin={(taskId, page) => void scissor('merge', taskId, page)}
                  onOpenPackage={(packageId) => setSheet({ type: 'package', packageId })}
                  summary={
                    req || opt ? (
                      <>
                        {req && <ProgressLine text={req} status={countsSymbol(section.required)} />}
                        {opt && <ProgressLine text={opt} status={countsSymbol(section.optional)} />}
                      </>
                    ) : null
                  }
                />
              );
            })}
          </>
        )}
      </div>

      {toast && (
        <div className="toast" key={toast.key} role="status" aria-live="polite">
          <span>{toast.text}</span>
          <button type="button" className="toast__close" aria-label="Hinweis schließen" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      {sheet?.type === 'package' && sheetInfo && (
        <PackageSheet
          key={sheet.packageId}
          info={sheetInfo}
          event={sheetEvent}
          bounds={state.bounds}
          todayIso={localIsoDate()}
          flow={flow}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.type === 'manual' && weekId && (
        <ManualSheet
          weekId={weekId}
          subjects={subjects}
          onSubmit={async (input) => {
            const r = await actions.createManual(input);
            if (r.ok) {
              setSheet(null);
              setNotice(r.message);
              return { ok: true, errors: [], message: r.message };
            }
            return { ok: false, errors: r.errors, message: r.message };
          }}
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
