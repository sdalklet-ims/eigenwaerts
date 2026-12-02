// Tab „Arbeiten“: Klassenarbeiten wochenuebergreifend (kommend aufsteigend, vergangen
// einklappbar), je Arbeit Lernpakete mit sachlichem Fortschritt, „Angaben ergänzen“,
// „Neue Klassenarbeit“, Rueckblick ab dem Tag der Arbeit, Konflikte bei geaenderten Arbeiten.
// Lernpakete legt nur das Kind an – es gibt keine automatischen Pakete oder Vorschlaege.
// Planungsschritte (einplanen, verschieben, herausnehmen, Schaetzung) sind rueckgaengig zu machen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/planner.css';
import '../../styles/homework.css';
import '../../styles/exams.css';
import type { Id } from '../../types';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { Greeting } from '../profile/ui/Greeting';
import { localIsoDate } from '../calendar/state/controller';
import { ChoiceDialog, type ChoiceSpec } from '../calendar/ui/Sheet';
import { useWeekCalendar } from '../calendar/useWeekCalendar';
import { ExamCard, ExamConflictNotice, ExamsEmptyState } from './components';
import { REFLECTION_INVITE, hasAnyAnswer, type ExamConflictView, type ExamOverviewItem } from './logic';
import { examActions } from './state/actions';
import { useExamsTab } from './state/data';
import { examPackageFlow } from './state/flow';
import { examColorVar } from './state/view';
import { AddPackageSheet } from './ui/AddPackageSheet';
import { ExamEditSheet } from './ui/ExamEditSheet';
import { ExamPackageSheet } from './ui/ExamPackageSheet';
import { ReflectionSheet } from './ui/ReflectionSheet';

const TOAST_MS = 4500;

type SheetState =
  | { type: 'package'; packageId: Id }
  | { type: 'add'; examId: Id; intro?: string }
  | { type: 'edit'; examId: Id | null }
  | { type: 'reflect'; examId: Id; startIn: 'ask' | 'view' }
  | null;

/** Text fuer ExamConflictNotice: was sich geaendert hat, ohne Wochen-ID/Revision. */
export function examConflictDetail(view: ExamConflictView): string {
  const parts = [view.heading, ...view.changes.map((c) => `${c.text}.`)];
  if (view.kind === 'pruefung-entfernt') parts.push('„Übernehmen“ blendet sie aus.');
  if (view.localNote) parts.push(view.localNote);
  if (view.packageNote) parts.push(view.packageNote);
  return parts.join(' ');
}

export interface ExamsScreenProps {
  /** Beim Oeffnen zu dieser Arbeit scrollen (z. B. aus dem Kalender). */
  focusExamId?: Id | null;
}

export function ExamsScreen({ focusExamId = null }: ExamsScreenProps) {
  const db = useDatabase();
  const { state, controller } = useWeekCalendar();
  const todayIso = localIsoDate();
  const { status, data } = useExamsTab(db, state.revision, todayIso);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [choice, setChoice] = useState<{ spec: ChoiceSpec; resolve: (v: string) => void } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [laterInvites, setLaterInvites] = useState<ReadonlySet<Id>>(() => new Set());
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((text: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ text, key: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const ask = useCallback((spec: ChoiceSpec) => new Promise<string>((resolve) => setChoice({ spec, resolve })), []);
  const actions = useMemo(() => examActions(db, controller), [db, controller]);
  const flow = useMemo(() => examPackageFlow(actions, ask), [actions, ask]);

  // Aus dem Kalender: zur Arbeit scrollen (vergangene Arbeiten dafuer aufklappen).
  useEffect(() => {
    if (!focusExamId || status !== 'ready') return;
    if (data.overview.past.some((i) => i.exam.id === focusExamId)) setShowPast(true);
    const t = window.setTimeout(() => {
      scrollRef.current?.querySelector(`[data-exam-id="${CSS.escape(focusExamId)}"]`)?.scrollIntoView({ block: 'start' });
    }, 50);
    return () => window.clearTimeout(t);
  }, [focusExamId, status, data.overview.past]);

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

  const resolve = async (c: ExamConflictView, decision: 'uebernehmen' | 'beibehalten') => {
    const r = await actions.resolveConflict(c.id, decision);
    if (!r.ok) setNotice(r.message);
    else if (decision === 'beibehalten') setNotice('Alles bleibt, wie es ist.');
    else setNotice(r.report.message ?? 'Die Änderung ist übernommen. Deine Lernpakete und deine Planung bleiben erhalten.');
  };

  const openReflection = (item: ExamOverviewItem) => {
    const r = data.reflections.get(item.exam.id);
    setSheet({ type: 'reflect', examId: item.exam.id, startIn: r && hasAnyAnswer(r) ? 'view' : 'ask' });
  };

  const card = (item: ExamOverviewItem) => {
    const view = data.views.get(item.exam.id);
    if (!view) return null;
    const reflection = data.reflections.get(item.exam.id);
    const reflected = reflection ? hasAnyAnswer(reflection) : false;
    return (
      <div key={item.exam.id} className="exams__card" data-exam-id={item.exam.id} data-exam-source={item.exam.source}>
        <ExamCard
          exam={view}
          onOpenPackage={(packageId) => setSheet({ type: 'package', packageId })}
          onAddPackage={() => setSheet({ type: 'add', examId: item.exam.id })}
          {...(view.topicsKnown ? { onAddTopic: () => setSheet({ type: 'edit', examId: item.exam.id }) } : {})}
          onEdit={() => setSheet({ type: 'edit', examId: item.exam.id })}
          onReflect={() => openReflection(item)}
          reflectionAvailable={item.reflection !== 'noch-nicht'}
          reflectionLabel={reflected ? '📖 Rückblick ansehen' : 'Rückblick auf die Arbeit'}
        />
      </div>
    );
  };

  const { upcoming, past, reflectionDueIds } = data.overview;
  const invites = reflectionDueIds.filter((id) => !laterInvites.has(id)).map((id) => data.exams.get(id)).filter((e) => e !== undefined);
  const empty = status === 'ready' && upcoming.length === 0 && past.length === 0;

  const pkgSheet = sheet?.type === 'package' ? sheet : null;
  const pkgInfo = pkgSheet ? data.infos.get(pkgSheet.packageId) ?? null : null;
  const pkgEvent = pkgInfo?.pkg.calendarEventId ? data.events.get(pkgInfo.pkg.calendarEventId) ?? null : null;
  const addSheet = sheet?.type === 'add' ? sheet : null;
  const addExam = addSheet ? data.exams.get(addSheet.examId) ?? null : null;
  const editSheet = sheet?.type === 'edit' ? sheet : null;
  const reflectSheet = sheet?.type === 'reflect' ? sheet : null;
  const reflectExam = reflectSheet ? data.exams.get(reflectSheet.examId) ?? null : null;

  return (
    <section className="hw-screen exams-screen" aria-labelledby="exams-title" data-status={status} data-exams="">
      <div className="hw-screen__top exams-screen__top">
        <div className="exams-screen__head">
          <Greeting kontext="arbeiten" />
          <h1 id="exams-title" className="exams-screen__title">
            <span aria-hidden="true">✏️</span> Klassenarbeiten
          </h1>
        </div>
        <div className="hw-screen__tools" role="toolbar" aria-label="Arbeiten">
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
          <button type="button" className="tool-btn tool-btn--primary" data-action="new-exam" onClick={() => setSheet({ type: 'edit', examId: null })}>
            <span aria-hidden="true">➕</span> Neue Klassenarbeit
          </button>
        </div>
      </div>

      <div className="hw-screen__scroll" ref={scrollRef}>
        {notice && (
          <div className="hw-notice" role="status" data-notice="">
            <span>💬 {notice}</span>
            <button type="button" className="toast__close" aria-label="Hinweis schließen" onClick={() => setNotice(null)}>
              ✕
            </button>
          </div>
        )}

        {data.conflicts.length > 0 && (
          <section className="hw-conflicts" aria-label="Änderungen zu Klassenarbeiten">
            {data.conflicts.map((c) => (
              <div key={c.id} data-exam-conflict={c.examId}>
                <ExamConflictNotice
                  detail={examConflictDetail(c)}
                  onAccept={() => void resolve(c, 'uebernehmen')}
                  onKeep={() => void resolve(c, 'beibehalten')}
                />
              </div>
            ))}
          </section>
        )}

        {invites.map((exam) => (
          <section key={exam.id} className="exam-invite" aria-label="Einladung zum Zurückschauen" data-invite={exam.id}>
            <p className="exam-invite__text">
              <span aria-hidden="true">📖 </span>
              {REFLECTION_INVITE.text(exam.title)}
            </p>
            <div className="exam-actions">
              <button
                type="button"
                className="onb-btn onb-btn--primary"
                onClick={() => setSheet({ type: 'reflect', examId: exam.id, startIn: 'ask' })}
              >
                {REFLECTION_INVITE.accept}
              </button>
              <button type="button" className="onb-btn onb-btn--secondary" onClick={() => setLaterInvites((s) => new Set([...s, exam.id]))}>
                {REFLECTION_INVITE.later}
              </button>
            </div>
          </section>
        ))}

        {status === 'error' && (
          <p className="hw-screen__note" role="alert">
            Deine Klassenarbeiten konnten gerade nicht geladen werden. Lade die Seite bitte noch einmal neu.
          </p>
        )}

        {empty ? (
          <div className="exams__empty">
            <ExamsEmptyState />
            <p className="hw-screen__note">Weißt du schon von einer Arbeit? Du kannst sie oben mit „Neue Klassenarbeit“ selbst eintragen.</p>
          </div>
        ) : (
          <>
            {upcoming.length > 0 ? (
              <section className="exams__list" aria-labelledby="exams-upcoming">
                <h2 id="exams-upcoming" className="exams__heading">
                  Kommende Arbeiten
                </h2>
                {upcoming.map(card)}
              </section>
            ) : (
              status === 'ready' && <p className="hw-screen__note">Gerade ist keine Arbeit angekündigt.</p>
            )}
            {past.length > 0 && (
              <section className="exams__past" aria-label="Vergangene Arbeiten">
                <button
                  type="button"
                  className="exams__past-toggle"
                  aria-expanded={showPast}
                  data-action="toggle-past"
                  onClick={() => setShowPast((v) => !v)}
                >
                  <span aria-hidden="true">{showPast ? '▾' : '▸'}</span> Vergangene Arbeiten ({past.length})
                </button>
                {showPast && <div className="exams__list">{past.map(card)}</div>}
              </section>
            )}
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

      {pkgSheet && pkgInfo && (
        <ExamPackageSheet
          key={pkgSheet.packageId}
          info={pkgInfo}
          event={pkgEvent}
          bounds={state.bounds}
          todayIso={todayIso}
          flow={flow}
          onFollowUp={() =>
            setSheet({ type: 'add', examId: pkgInfo.exam.id, intro: 'Noch eine Lerneinheit: Wie soll dein neues Lernpaket heißen?' })
          }
          onNotice={showToast}
          onClose={() => setSheet(null)}
        />
      )}

      {addSheet && addExam && (
        <AddPackageSheet
          key={`${addSheet.examId}-${addSheet.intro ?? ''}`}
          db={db}
          exam={addExam}
          colorVar={examColorVar(addExam, data.subjects)}
          hasPackages={[...data.infos.values()].some((i) => i.exam.id === addExam.id)}
          actions={actions}
          {...(addSheet.intro ? { intro: addSheet.intro } : {})}
          onDone={(message) => {
            setSheet(null);
            showToast(message);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {editSheet && (
        <ExamEditSheet
          key={editSheet.examId ?? 'neu'}
          exam={editSheet.examId ? data.exams.get(editSheet.examId) ?? null : null}
          actions={actions}
          ask={ask}
          onDone={(message) => {
            setSheet(null);
            showToast(message);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {reflectSheet && reflectExam && (
        <ReflectionSheet
          key={`${reflectSheet.examId}-${reflectSheet.startIn}`}
          exam={reflectExam}
          reflection={data.reflections.get(reflectExam.id)}
          actions={actions}
          startIn={reflectSheet.startIn}
          onDone={(message) => {
            if (message) showToast(message);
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
