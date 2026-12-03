// Tab „Woche“: interaktiver Wochenkalender.
// Ziehen (langes Druecken), Griffe zur Groessenaenderung, Antippen → Detail-Sheet,
// leere Flaeche/„Neuer Eintrag“ → Anlegen-Sheet. Alles wird sofort gespeichert und
// ist rueckgaengig zu machen. Rueckfragen statt automatischer Umplanung.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import '../../styles/calendar.css';
import '../../styles/planner.css';
import type { CalendarEvent, Id, IsoDate, PackageStatus } from '../../types';
import { Greeting } from '../profile/ui/Greeting';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { isoWeekIdOf } from '../../utils/dates';
import { ProgressLine } from '../homework/components/StatusNotices';
import { ESTIMATE_MESSAGES, planPackageEventChange, planPackagePlacement, weekRequiredText, type SchedulingPlan } from '../homework/logic';
import { homeworkActions } from '../homework/state/actions';
import { useHomeworkWeek } from '../homework/state/data';
import { packageFlow, type PackageFlow } from '../homework/state/flow';
import { progressSymbol, type PackageInfo } from '../homework/state/view';
import { PackageSheet } from '../homework/ui/PackageSheet';
import { UnscheduledPanel, type UnscheduledExamPanelGroup } from '../homework/ui/UnscheduledPanel';
import { ExamDayHint, ExamTimeMarker } from '../exams/components';
import { examWhenLine, formatExamDate, planExamPackageEventChange, planExamPackagePlacement, type ExamCalendarItem } from '../exams/logic';
import { examActions } from '../exams/state/actions';
import { useExamPlanning } from '../exams/state/data';
import { examPackageFlow, type ExamPackageFlow } from '../exams/state/flow';
import { examColorVar, examPackagesInWeek, examWeekProgressText, type ExamPackageInfo } from '../exams/state/view';
import { AddPackageSheet } from '../exams/ui/AddPackageSheet';
import { ExamPackageSheet } from '../exams/ui/ExamPackageSheet';
import { WeekGrid, WeekHeader } from './components';
import { WEEKDAYS_LONG, formatDayMonth } from './components/format';
import { symbolFor } from './components/kinds';
import type { GridDayIndex } from './components/types';
import { buildDisplacedPrompt, computeDayLoad, minutesToTime, suggestPlanningHint, type HortChange, type PlanningHint } from './logic';
import { useGridGestures, type DragPreview } from './interaction/useGridGestures';
import { localIsoDate } from './state/controller';
import type { CreateDraft, Plan, SeriesScope } from './state/planner';
import { packagePlacementItems, placementItems, toGridBlocks, type ViewEntry } from './state/weekData';
import { useWeekCalendar } from './useWeekCalendar';
import { CreateSheet } from './ui/CreateSheet';
import { EntrySheet, type EntryPatch } from './ui/EntrySheet';
import { isTaskKind } from './ui/entryKinds';
import { ChoiceDialog, Sheet, type ChoiceSpec } from './ui/Sheet';
import { REVIEW_UI_TEXTS, type PlanningIdeas } from '../weekbook/logic';
import { hidePlanningIdeas, loadPlanningIdeas } from '../weekbook/services';
import { PlanningIdeasNotice } from '../weekbook/ui/PlanningIdeasNotice';
import { WeekReviewSheet } from '../weekbook/ui/WeekReviewSheet';

const PX_PER_HOUR = 80;
const TOAST_MS = 4500;

type SheetState =
  | { type: 'entry'; id: Id; scope?: SeriesScope; message: string | null; intro?: string; displaced?: boolean }
  | { type: 'create'; date: IsoDate; minute: number; message: string | null }
  | { type: 'hint'; date: IsoDate; hint: PlanningHint }
  | { type: 'package'; packageId: Id; eventId?: Id; intro?: string; displaced?: boolean }
  | { type: 'exam-package'; packageId: Id; eventId?: Id; intro?: string; displaced?: boolean }
  | { type: 'exam-add'; examId: Id; intro?: string }
  | { type: 'exam-info'; item: ExamCalendarItem }
  | { type: 'week-review' }
  | null;

const PANEL_PREF_KEY = 'eigenwaerts.nochEinzuplanen';

function readPanelPref(): boolean {
  try {
    return window.localStorage.getItem(PANEL_PREF_KEY) !== 'zu';
  } catch {
    return true;
  }
}

function writePanelPref(open: boolean): void {
  try {
    window.localStorage.setItem(PANEL_PREF_KEY, open ? 'auf' : 'zu');
  } catch {
    // ohne Speicher: gilt bis zum Neuladen
  }
}

/** Ergebnis einer Paket-Pruefung (Hausaufgaben- oder Lernpaket) als Vorschau-Status beim Ziehen. */
function planToPreview(
  plan: SchedulingPlan | { ok: true } | { ok: false; needsConfirmation: boolean; message: string },
): { status: 'ok' | 'confirm' | 'reject'; message: string | null } {
  if (plan.ok) return { status: 'ok', message: null };
  if (plan.needsConfirmation) return { status: 'confirm', message: plan.message };
  return { status: 'reject', message: plan.message };
}

interface Toast {
  text: string;
  key: number;
}

interface ApplyResult {
  ok: boolean;
  message?: string | null;
  resultId?: Id | null;
  scope?: SeriesScope;
  displacedMessage?: string | null;
}

/** Hinweistexte sprechen von „heute“; fuer andere Tage den Wochentag nennen. */
function hintText(hint: PlanningHint, date: IsoDate, todayIso: IsoDate, dayIndex: number): string {
  if (date === todayIso) return hint.message;
  return hint.message.replace(/\bheute\b/, `am ${WEEKDAYS_LONG[dayIndex] ?? 'diesem Tag'}`);
}

const makePreviewId = (prefix: string) => `${prefix}:vorschau`;

/** Zeitmarke im Raster (nur Startzeit) oder Hinweis im Tageskopf? */
function examPlacement(item: ExamCalendarItem, startMin: number, endMin: number): 'raster' | 'kopf' {
  if (item.kind !== 'zeitmarke' || !item.time) return 'kopf';
  const [h, m] = item.time.split(':').map(Number);
  const min = (h ?? 0) * 60 + (m ?? 0);
  return min >= startMin && min < endMin ? 'raster' : 'kopf';
}

export interface WeekPlannerProps {
  /** Antippen eines Pruefungshinweises → „Zu den Arbeiten“. */
  onOpenExam?: (examId: Id) => void;
}

export function WeekPlanner({ onOpenExam }: WeekPlannerProps = {}) {
  const { state, controller } = useWeekCalendar();
  const { view, bounds } = state;
  const rootRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [choice, setChoice] = useState<{ spec: ChoiceSpec; resolve: (v: string) => void } | null>(null);
  const [displacedQueue, setDisplacedQueue] = useState<{ ids: Id[]; change: HortChange }>({ ids: [], change: 'unchanged' });
  const [dismissedHints, setDismissedHints] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);

  const db = useDatabase();
  const weekId = isoWeekIdOf(state.monday);
  const { week: hw } = useHomeworkWeek(db, weekId, state.revision);
  const todayIso = localIsoDate();
  const ex = useExamPlanning(db, state.monday, state.revision, todayIso);
  const [panelOpen, setPanelOpen] = useState(readPanelPref);
  // Pakete, die hier gerade abgehakt wurden: nur deren Häkchen zeichnet sich.
  const [justDone, setJustDone] = useState<ReadonlySet<Id>>(() => new Set());

  // Ideen aus der Wochenreflexion der Vorwoche (nur Erinnerung, nichts wird geplant).
  const [ideas, setIdeas] = useState<PlanningIdeas | null>(null);
  const [ideasVersion, setIdeasVersion] = useState(0);
  const [closedIdeas, setClosedIdeas] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    let alive = true;
    if (!weekId) {
      setIdeas(null);
      return;
    }
    loadPlanningIdeas(db, weekId)
      .then((r) => alive && setIdeas(r))
      .catch(() => alive && setIdeas(null));
    return () => {
      alive = false;
    };
  }, [db, weekId, ideasVersion]);
  const shownIdeas = ideas && !closedIdeas.has(`${weekId}|${ideas.reflectionId}`) ? ideas : null;

  /** Paket zu einem Kalendereintrag (null = kein Paket-Eintrag). */
  const packageOfEntry = useCallback(
    (id: Id): { info: PackageInfo; event: CalendarEvent } | null => {
      const event = view.entries.get(id)?.event ?? null;
      const ref = event?.packageRef;
      if (!event || ref?.type !== 'assignmentPackage') return null;
      const info = hw.info.get(ref.id);
      return info ? { info, event } : null;
    },
    [view, hw.info],
  );

  /** Lernpaket zu einem Kalendereintrag (null = kein Lernpaket-Eintrag). */
  const examOfEntry = useCallback(
    (id: Id): { info: ExamPackageInfo; event: CalendarEvent } | null => {
      const event = view.entries.get(id)?.event ?? null;
      const ref = event?.packageRef;
      if (!event || ref?.type !== 'examLearningPackage') return null;
      const info = ex.infos.get(ref.id);
      return info ? { info, event } : null;
    },
    [view, ex.infos],
  );

  const blocks = useMemo(() => {
    // Hausaufgabenpakete wie bisher, Lernpakete ueber loadExamBlockInfo (hwInfo(e) ?? examBlock.resolve(e)).
    const hwInfo = (e: CalendarEvent) => {
      const ref = e.packageRef;
      if (ref?.type !== 'assignmentPackage') return null;
      const info = hw.info.get(ref.id);
      if (!info) return null;
      return {
        packageId: info.pkg.id,
        title: info.title,
        colorVar: info.colorVar,
        status: info.pkg.status,
        ...(justDone.has(info.pkg.id) ? { animateDone: true } : {}),
      };
    };
    const examInfo = (e: CalendarEvent) => {
      const b = ex.resolve(e);
      if (!b) return null;
      // Paketname zuerst: in schmalen Spalten bleibt so das Wichtigste lesbar („Einmaleins üben · Mathearbeit“).
      const info = ex.infos.get(b.packageId);
      return {
        ...b,
        ...(info ? { title: `${info.label} · ${info.exam.title}` } : {}),
        ...(justDone.has(b.packageId) ? { animateDone: true } : {}),
      };
    };
    return toGridBlocks(view, (e) => hwInfo(e) ?? examInfo(e));
  }, [view, hw.info, ex, justDone]);
  const weekdays = useMemo(() => view.dates.slice(0, 5), [view.dates]);

  const showToast = useCallback((text: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ text, key: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const ask = useCallback(
    (spec: ChoiceSpec) =>
      new Promise<string>((resolve) => {
        setChoice({ spec, resolve });
      }),
    [],
  );
  const answer = (value: string) => {
    choice?.resolve(value);
    setChoice(null);
  };

  const actions = useMemo(() => homeworkActions(db, controller), [db, controller]);
  const flow: PackageFlow = useMemo(() => {
    const base = packageFlow(actions, ask);
    return {
      ...base,
      setStatus: async (info: PackageInfo, status: PackageStatus) => {
        setJustDone((set) => {
          const next = new Set(set);
          if (status === 'geschafft') next.add(info.pkg.id);
          else next.delete(info.pkg.id);
          return next;
        });
        return base.setStatus(info, status);
      },
    };
  }, [actions, ask]);

  const exActions = useMemo(() => examActions(db, controller), [db, controller]);
  const exFlow: ExamPackageFlow = useMemo(() => {
    const base = examPackageFlow(exActions, ask);
    return {
      ...base,
      setStatus: async (info: ExamPackageInfo, status: PackageStatus) => {
        setJustDone((set) => {
          const next = new Set(set);
          if (status === 'geschafft') next.add(info.pkg.id);
          else next.delete(info.pkg.id);
          return next;
        });
        return base.setStatus(info, status);
      },
    };
  }, [exActions, ask]);

  const askScope = useCallback(
    (entry: ViewEntry, action: 'ändern' | 'entfernen') =>
      ask({
        title: `Nur diesen Termin ${action} oder alle?`,
        text: `„${entry.title}“ ist jede Woche eingetragen.`,
        choices: [
          { value: 'one', label: 'Nur diesen Termin', primary: true },
          { value: 'all', label: '🔁 Alle Termine' },
          { value: 'cancel', label: 'Abbrechen' },
        ],
        dismissValue: 'cancel',
      }),
    [ask],
  );

  const askConfirm = useCallback(
    (entryKind: ViewEntry['kind'] | null, withIds: Id[]) => {
      const names = withIds
        .map((id) => view.entries.get(id))
        .filter((e): e is ViewEntry => !!e)
        .map((e) => `${symbolFor(e.kind, e.collisionClass)} ${e.title}`);
      const what = entryKind && isTaskKind(entryKind) ? 'die Aufgabe' : 'der Eintrag';
      return ask({
        title: `Hier ist schon etwas Schönes geplant. Soll ${what} trotzdem hierhin?`,
        text: names.length > 0 ? `Dort steht: ${names.join(', ')}` : undefined,
        choices: [
          { value: 'yes', label: 'Ja', primary: true },
          { value: 'no', label: 'Nein' },
        ],
        dismissValue: 'no',
      });
    },
    [ask, view.entries],
  );

  /** Gemeinsamer Ablauf nach planUpdate/planCreate/planRemove. */
  const finish = useCallback(
    async (plan: Plan, kind: ViewEntry['kind'] | null): Promise<ApplyResult> => {
      if (plan.status === 'rejected') return { ok: false, message: plan.message };
      if (plan.status === 'unchanged') return { ok: true };
      if (plan.status === 'needsScope') return { ok: false };
      if (plan.confirmation) {
        const a = await askConfirm(kind, plan.confirmation.withIds);
        if (a !== 'yes') return { ok: false };
      }
      const saved = await controller.commit(plan.step);
      if (!saved) {
        showToast('Das konnte gerade nicht gespeichert werden. Versuch es bitte gleich noch einmal.');
        return { ok: false };
      }
      if (plan.displaced) {
        const d = plan.displaced;
        setDisplacedQueue((q) => ({ ids: [...new Set([...q.ids, ...d.ids])], change: d.change }));
      }
      return { ok: true, resultId: plan.resultId, displacedMessage: plan.displaced?.message ?? null };
    },
    [askConfirm, controller, showToast],
  );

  const applyUpdate = useCallback(
    async (id: Id, patch: EntryPatch, scope?: SeriesScope): Promise<ApplyResult> => {
      const entry = controller.getState().view.entries.get(id);
      if (!entry) return { ok: false, message: 'Diesen Eintrag gibt es nicht mehr.' };
      const req = {
        id,
        date: patch.date ?? entry.date,
        startTime: patch.startTime ?? entry.startTime,
        endTime: patch.endTime ?? entry.endTime,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(scope ? { scope } : {}),
      };
      let plan = controller.planUpdate(req);
      let usedScope = scope;
      if (plan.status === 'needsScope') {
        const a = await askScope(entry, 'ändern');
        if (a !== 'one' && a !== 'all') return { ok: false };
        usedScope = a;
        plan = controller.planUpdate({ ...req, scope: a });
      }
      const result = await finish(plan, entry.kind);
      return { ...result, scope: usedScope };
    },
    [askScope, controller, finish],
  );

  // ------------------------------------------------------------------ Ziehen
  const { preview, consumeClick } = useGridGestures(
    rootRef,
    { pxPerHour: PX_PER_HOUR, bounds },
    {
      getOrigin: (id) => {
        const b = blocks.find((x) => x.id === id);
        return b ? { dayIndex: b.dayIndex, startMin: b.startMin, endMin: b.endMin } : null;
      },
      evaluate: (id, dayIndex, range) => {
        const date = view.dates[dayIndex];
        if (!date) return { status: 'reject', message: null };
        const linked = packageOfEntry(id);
        if (linked) {
          // Paket-Block: dieselbe Pruefung wie movePackageEvent (Dauer = Schaetzung, Zeitmarken inklusive).
          const plan = planPackageEventChange(
            linked.event,
            { date, startTime: minutesToTime(range.start), existing: packagePlacementItems(view), horts: view.horts, bounds },
            '',
          );
          return planToPreview(plan);
        }
        const exam = examOfEntry(id);
        if (exam) {
          // Lernpaket-Block: wie moveExamPackageEvent (nie nach der Arbeit, nie ueber die Zeitmarke).
          const plan = planExamPackageEventChange(
            exam.event,
            exam.info.exam,
            { date, startTime: minutesToTime(range.start), existing: placementItems(view), horts: view.horts, bounds },
            view.marks,
            '',
          );
          return planToPreview(plan);
        }
        return controller.preview(id, date, minutesToTime(range.start), minutesToTime(range.end));
      },
      getExternal: (packageId) => {
        const info = hw.info.get(packageId) ?? ex.infos.get(packageId);
        if (!info) return { message: 'Dieses Paket gibt es nicht mehr.' };
        if (info.minutes === null) return { message: ESTIMATE_MESSAGES.needed };
        return { minutes: info.minutes };
      },
      evaluateExternal: (packageId, dayIndex, range) => {
        const date = view.dates[dayIndex];
        const examInfo = ex.infos.get(packageId);
        if (date && examInfo) {
          // Vorpruefung wie scheduleExamPackage: Hort ok, Schule nein, nie nach der Arbeit, nie ueber die Zeitmarke.
          const plan = planExamPackagePlacement(
            examInfo.pkg,
            examInfo.exam,
            { date, startTime: minutesToTime(range.start), existing: placementItems(view), horts: view.horts, bounds },
            view.marks,
            '',
            makePreviewId,
          );
          return planToPreview(plan);
        }
        const info = hw.info.get(packageId);
        if (!date || !info) return { status: 'reject', message: null };
        // Vorpruefung wie schedulePackage (planPackagePlacement → canPlace), ohne zu speichern.
        const plan = planPackagePlacement(
          info.pkg,
          info.assignment,
          info.subject,
          { date, startTime: minutesToTime(range.start), existing: packagePlacementItems(view), horts: view.horts, bounds },
          '',
          makePreviewId,
        );
        return planToPreview(plan);
      },
      onDrop: async (p: DragPreview) => {
        const date = view.dates[p.dayIndex];
        if (!date) return false;
        if (p.source === 'external') {
          const examInfo = ex.infos.get(p.id);
          if (examInfo) {
            const r = await exFlow.schedule(examInfo, date, minutesToTime(p.startMin));
            if (r.ok) showToast(`„${examInfo.label}“ ist eingeplant. Mit „Rückgängig“ nimmst du es wieder heraus.`);
            else if (r.message) showToast(r.message);
            return r.ok;
          }
          const info = hw.info.get(p.id);
          if (!info) return false;
          const r = await flow.schedule(info, date, minutesToTime(p.startMin));
          if (r.ok) showToast(`${info.title} ist eingeplant. Mit „Rückgängig“ nimmst du es wieder heraus.`);
          else if (r.message) showToast(r.message);
          return r.ok;
        }
        const linked = packageOfEntry(p.id);
        if (linked) {
          const r = await flow.move(linked.info, date, minutesToTime(p.startMin));
          if (!r.ok && r.message) showToast(r.message);
          return r.ok;
        }
        const exam = examOfEntry(p.id);
        if (exam) {
          const r = await exFlow.move(exam.info, date, minutesToTime(p.startMin));
          if (!r.ok && r.message) showToast(r.message);
          return r.ok;
        }
        const r = await applyUpdate(p.id, { date, startTime: minutesToTime(p.startMin), endTime: minutesToTime(p.endMin) });
        if (!r.ok && r.message) showToast(r.message);
        if (r.ok && r.displacedMessage) showToast(r.displacedMessage);
        if (r.ok && r.resultId) setSelectedId(r.resultId);
        return r.ok;
      },
      onReject: (message) => showToast(message ?? 'Hier geht es leider nicht. Such dir gern eine andere Zeit aus.'),
      onSelect: (id) => {
        if (view.entries.has(id)) setSelectedId(id);
      },
    },
    state.status === 'ready' && sheet === null && choice === null,
  );

  // ------------------------------------------------------------- Antippen
  const onBlockTap = (id: string) => {
    if (consumeClick()) return;
    setSelectedId(id);
    const linked = packageOfEntry(id);
    const exam = linked ? null : examOfEntry(id);
    if (linked) setSheet({ type: 'package', packageId: linked.info.pkg.id, eventId: id });
    else if (exam) setSheet({ type: 'exam-package', packageId: exam.info.pkg.id, eventId: id });
    else setSheet({ type: 'entry', id, message: null });
  };

  const openPackage = (packageId: Id) => {
    if (consumeClick()) return;
    if (ex.infos.has(packageId)) setSheet({ type: 'exam-package', packageId });
    else setSheet({ type: 'package', packageId });
  };

  const togglePanel = () => {
    setPanelOpen((open) => {
      writePanelPref(!open);
      return !open;
    });
  };

  const onEmptyTap = (dayIndex: GridDayIndex, minute: number) => {
    if (consumeClick()) return;
    if (selectedId) {
      setSelectedId(null); // erst Auswahl aufheben
      return;
    }
    const date = view.dates[dayIndex];
    if (date) setSheet({ type: 'create', date, minute, message: null });
  };

  const openCreate = () => {
    const firstDay = weekdays.includes(todayIso) ? todayIso : (weekdays[0] ?? todayIso);
    setSheet({ type: 'create', date: firstDay, minute: Math.max(bounds.startMinutes, 15 * 60), message: null });
  };

  // ------------------------------------------------------------ Sheets
  const entrySheet = sheet?.type === 'entry' ? sheet : null;
  const sheetEntry = entrySheet ? view.entries.get(entrySheet.id) ?? null : null;

  const closeSheet = () => {
    if (sheet?.type === 'entry' && sheet.displaced) {
      setDisplacedQueue((q) => ({ ...q, ids: q.ids.filter((x) => x !== sheet.id) }));
    }
    if ((sheet?.type === 'package' || sheet?.type === 'exam-package') && sheet.displaced && sheet.eventId) {
      const done = sheet.eventId;
      setDisplacedQueue((q) => ({ ...q, ids: q.ids.filter((x) => x !== done) }));
    }
    setSheet(null);
  };

  const examSheet = sheet?.type === 'exam-package' ? sheet : null;
  const examSheetInfo = examSheet ? ex.infos.get(examSheet.packageId) ?? null : null;
  const examSheetEvent: CalendarEvent | null = (() => {
    const id = examSheetInfo?.pkg.calendarEventId;
    if (!id) return null;
    return view.entries.get(id)?.event ?? ex.events.get(id) ?? null;
  })();
  const examAddExam = sheet?.type === 'exam-add' ? [...ex.infos.values()].find((i) => i.exam.id === sheet.examId)?.exam ?? null : null;
  const packageSheet = sheet?.type === 'package' ? sheet : null;
  const sheetInfo = packageSheet ? hw.info.get(packageSheet.packageId) ?? null : null;
  const sheetPackageEvent: CalendarEvent | null = (() => {
    const id = sheetInfo?.pkg.calendarEventId;
    if (!id) return null;
    return view.entries.get(id)?.event ?? hw.events.get(id) ?? null;
  })();

  const onSheetApply = async (patch: EntryPatch) => {
    if (!entrySheet) return;
    const r = await applyUpdate(entrySheet.id, patch, entrySheet.scope);
    setSheet((s) => {
      if (s?.type !== 'entry' || s.id !== entrySheet.id) return s;
      if (!r.ok) return { ...s, message: r.message ?? null };
      return { ...s, id: r.resultId ?? s.id, scope: r.scope ?? s.scope, message: r.displacedMessage ?? null };
    });
    if (r.ok && r.resultId) {
      setSelectedId(r.resultId);
      if (entrySheet.displaced && r.resultId !== entrySheet.id) {
        setDisplacedQueue((q) => ({ ...q, ids: q.ids.filter((x) => x !== entrySheet.id) }));
      }
    }
  };

  const onSheetRemove = async () => {
    if (!entrySheet || !sheetEntry) return;
    let plan = controller.planRemove(entrySheet.id, entrySheet.scope);
    if (plan.status === 'needsScope') {
      const a = await askScope(sheetEntry, 'entfernen');
      if (a !== 'one' && a !== 'all') return;
      plan = controller.planRemove(entrySheet.id, a);
    }
    const label = plan.status === 'ready' ? plan.step.label : null;
    const displacedMsg = plan.status === 'ready' ? plan.displaced?.message ?? null : null;
    if (plan.status === 'ready') plan = { ...plan, displaced: null }; // beim Entfernen nur Hinweis, keine Rueckfrage
    const r = await finish(plan, sheetEntry.kind);
    if (r.ok) {
      closeSheet();
      setSelectedId(null);
      showToast([label ? `${label}.` : null, displacedMsg, 'Mit „Rückgängig“ holst du es zurück.'].filter(Boolean).join(' '));
    }
  };

  const onCreate = async (draft: CreateDraft, fallbackTitle: string) => {
    const r = await finish(controller.planCreate(draft, fallbackTitle), draft.kind);
    if (r.ok) {
      setSheet(null);
      if (r.resultId) setSelectedId(r.resultId);
    } else if (r.message) {
      setSheet((s) => (s?.type === 'create' ? { ...s, message: r.message ?? null } : s));
    }
  };

  // Rueckfrage zu verdraengten Aufgaben, sobald kein anderes Sheet offen ist.
  const idle = sheet === null && choice === null && preview === null;
  useEffect(() => {
    if (!idle || displacedQueue.ids.length === 0) return;
    const next = displacedQueue.ids.find((id) => view.entries.has(id) && view.hortInfo[id]?.placement !== 'inside');
    if (!next) {
      setDisplacedQueue({ ids: [], change: 'unchanged' });
      return;
    }
    const e = view.entries.get(next)!;
    setSelectedId(next);
    const linked = packageOfEntry(next);
    const exam = linked ? null : examOfEntry(next);
    const intro = buildDisplacedPrompt(linked?.info.title ?? exam?.info.title ?? e.title, displacedQueue.change);
    if (linked) setSheet({ type: 'package', packageId: linked.info.pkg.id, eventId: next, displaced: true, intro });
    else if (exam) setSheet({ type: 'exam-package', packageId: exam.info.pkg.id, eventId: next, displaced: true, intro });
    else setSheet({ type: 'entry', id: next, message: null, displaced: true, intro });
  }, [idle, displacedQueue, view, packageOfEntry, examOfEntry]);

  // Escape hebt die Auswahl auf (Tastatur).
  useEffect(() => {
    if (sheet !== null || choice !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, choice]);

  // --------------------------------------------------------- Rueckgaengig
  const undo = async () => {
    const r = await controller.undoStep();
    if (r?.ok) showToast(`↶ Rückgängig: ${r.label}`);
    else if (r) showToast(r.message);
    setSelectedId(null);
  };
  const redo = async () => {
    const r = await controller.redoStep();
    if (r?.ok) showToast(`↷ Wiederholt: ${r.label}`);
    else if (r) showToast(r.message);
    setSelectedId(null);
  };

  // ------------------------------------------------------ Planungshinweise
  const hints = useMemo(() => {
    const out = new Map<IsoDate, PlanningHint>();
    for (const date of weekdays) {
      const hint = suggestPlanningHint(computeDayLoad(view.events, view.horts, { date, dayBounds: bounds }));
      if (hint) out.set(date, hint);
    }
    return out;
  }, [view, weekdays, bounds]);

  // ------------------------------------------------- Klassenarbeiten im Raster
  const examHead = useMemo(() => {
    const byDay = new Map<number, ExamCalendarItem[]>();
    const weekend: ExamCalendarItem[] = [];
    for (const item of ex.items) {
      if (item.dayIndex > 4) weekend.push(item);
      else if (examPlacement(item, bounds.startMinutes, bounds.endMinutes) === 'kopf') byDay.set(item.dayIndex, [...(byDay.get(item.dayIndex) ?? []), item]);
    }
    return { byDay, weekend };
  }, [ex.items, bounds]);
  const examColor = (item: ExamCalendarItem) => examColorVar(item, ex.subjects);
  const openExamInfo = (item: ExamCalendarItem) => setSheet({ type: 'exam-info', item });

  const renderExamHints = (dayIndex: GridDayIndex) =>
    (examHead.byDay.get(dayIndex) ?? []).map((item) => (
      <button
        key={item.examId}
        type="button"
        className="cal-exam-hint"
        data-exam-hint={item.examId}
        aria-label={`${item.label}. Antippen für mehr.`}
        onClick={() => openExamInfo(item)}
      >
        <ExamDayHint title={item.time ? `${item.title} ${item.time}` : item.title} subjectColorVar={examColor(item)} />
      </button>
    ));

  const renderHeadExtra = (dayIndex: GridDayIndex) => {
    const date = view.dates[dayIndex];
    const hint = date ? hints.get(date) : undefined;
    const examHints = renderExamHints(dayIndex);
    if (!date || !hint || dismissedHints.has(`${date}|${hint.code}`)) return examHints.length ? <>{examHints}</> : null;
    return (
      <>
      {examHints}
      <button
        type="button"
        className="cal-hint"
        aria-label={`Frage zu ${WEEKDAYS_LONG[dayIndex]}: ${hintText(hint, date, todayIso, dayIndex)}`}
        onClick={() => setSheet({ type: 'hint', date, hint })}
      >
        <span aria-hidden="true">💭</span>
      </button>
      </>
    );
  };

  // ------------------------------------------------------------- Overlay
  const renderMarks = (dayIndex: GridDayIndex) =>
    ex.items
      .filter((item) => item.dayIndex === dayIndex && examPlacement(item, bounds.startMinutes, bounds.endMinutes) === 'raster' && item.time)
      .map((item) => {
        const [h, m] = (item.time ?? '00:00').split(':').map(Number);
        const top = (((h ?? 0) * 60 + (m ?? 0) - bounds.startMinutes) / 60) * PX_PER_HOUR;
        return (
          <div key={item.examId} className="cal-exam-mark" style={{ top }} data-exam-mark={item.examId}>
            <button
              type="button"
              className="cal-exam-mark__btn"
              aria-label={`${item.label}. Nur die Startzeit, die Dauer ist offen. Antippen für mehr.`}
              onClick={(e) => {
                e.stopPropagation();
                openExamInfo(item);
              }}
            >
              <ExamTimeMarker title={item.title} timeLabel={item.time ?? ''} subjectColorVar={examColor(item)} />
            </button>
          </div>
        );
      });

  const renderOverlay = (dayIndex: GridDayIndex) => {
    const marks = renderMarks(dayIndex);
    const ghost = renderGhost(dayIndex);
    return marks.length || ghost ? (
      <>
        {marks}
        {ghost}
      </>
    ) : null;
  };

  const renderGhost = (dayIndex: GridDayIndex) => {
    if (!preview) return null;
    let p = preview;
    if (p.phase === 'return') {
      const b = blocks.find((x) => x.id === p.id);
      if (!b) return null;
      p = { ...p, dayIndex: b.dayIndex, startMin: b.startMin, endMin: b.endMin };
    }
    if (p.dayIndex !== dayIndex || p.outside) return null;
    const top = ((p.startMin - bounds.startMinutes) / 60) * PX_PER_HOUR;
    const height = ((p.endMin - p.startMin) / 60) * PX_PER_HOUR;
    const entry = p.source === 'grid' ? view.entries.get(p.id) : undefined;
    const ghostInfo =
      p.source === 'external' ? (hw.info.get(p.id) ?? ex.infos.get(p.id)) : (packageOfEntry(p.id)?.info ?? examOfEntry(p.id)?.info);
    const ghostKind = ghostInfo ? 'aufgabe' : (entry?.kind ?? 'sonstiges');
    const ghostTitle = ghostInfo?.title ?? entry?.title;
    const ghostSymbol = ghostInfo ? symbolFor('aufgabe') : entry ? symbolFor(entry.kind, entry.collisionClass) : '';
    const stateText =
      p.status === 'ok' ? '✓ Passt' : p.status === 'confirm' ? '❓ Hier ist schon etwas' : '✋ Hier geht es nicht';
    const labelBelow = top < 60;
    return (
      <>
        <div className="cal-target-line" style={{ top }} aria-hidden="true" />
        <div
          className={`cal-ghost cal-ghost--${p.status} cal-ghost--${p.phase} cal-block--${ghostKind}`}
          style={{ top, height, ...(ghostInfo ? ({ '--block-color': `var(${ghostInfo.colorVar})` } as CSSProperties) : {}) }}
          aria-hidden="true"
        >
          {ghostTitle && (
            <span className="cal-ghost__title">
              {ghostSymbol} {ghostTitle}
            </span>
          )}
        </div>
        {p.phase !== 'return' && (
          <div
            className={`cal-ghost-label cal-ghost-label--${p.status}${labelBelow ? ' cal-ghost-label--below' : ''}`}
            style={labelBelow ? { top: top + height + 6 } : { top: top - 6 }}
            data-drag-label=""
            role="status"
          >
            <span className="cal-ghost-label__time">
              {minutesToTime(p.startMin)} – {minutesToTime(p.endMin)}
            </span>
            <span className="cal-ghost-label__state">{stateText}</span>
          </div>
        )}
      </>
    );
  };

  const sourceId = preview && preview.phase !== 'return' && preview.source === 'grid' ? preview.id : null;
  const draggingPackageId = preview && preview.phase !== 'return' && preview.source === 'external' ? preview.id : null;
  const showPanel = hw.packageCount > 0 || hw.unscheduledCount > 0 || ex.unscheduledCount > 0;
  const progressText = hw.packageCount > 0 ? weekRequiredText(hw.progress) : null;
  const examWeekPackages = examPackagesInWeek(ex.infos, ex.events, view.dates);
  const examProgress = examWeekProgressText(examWeekPackages);
  const examPanelGroups: UnscheduledExamPanelGroup[] = ex.unscheduled.map((g) => ({
    key: g.exam.id,
    title: g.exam.title,
    when: `${g.dateText} · ${g.dayText}`,
    colorVar: examColorVar(g.exam, ex.subjects),
    items: g.items.map((i) => ({ id: i.pkg.id, label: i.pkg.title, minutes: i.minutes, started: i.pkg.status === 'angefangen' })),
  }));
  const hasHeadHints = examHead.byDay.size > 0;

  return (
    <section className="planner" aria-labelledby="planner-title">
      <h1 id="planner-title" className="visually-hidden">
        Woche
      </h1>
      <div className="planner__top">
        <WeekHeader
          lead={<Greeting kontext="woche" />}
          weekStartIso={state.monday}
          onPrevWeek={() => {
            setSelectedId(null);
            void controller.prevWeek();
          }}
          onThisWeek={() => {
            setSelectedId(null);
            void controller.thisWeek();
          }}
          onNextWeek={() => {
            setSelectedId(null);
            void controller.nextWeek();
          }}
        />
        {(progressText || examProgress) && (
          <div className="planner__progress" data-progress="">
            {progressText && <ProgressLine text={progressText} status={progressSymbol(hw.progress)} />}
            {examProgress && (
              <span data-exam-progress="">
                <ProgressLine
                  text={examProgress}
                  status={
                    examWeekPackages.every((p) => p.status === 'geschafft')
                      ? 'geschafft'
                      : examWeekPackages.some((p) => p.status !== 'offen')
                        ? 'angefangen'
                        : 'offen'
                  }
                />
              </span>
            )}
          </div>
        )}
        {examHead.weekend.length > 0 && (
          <div className="planner__weekend-exams" data-weekend-exams="">
            {examHead.weekend.map((item) => (
              <button key={item.examId} type="button" className="cal-exam-hint" data-exam-hint={item.examId} onClick={() => openExamInfo(item)}>
                <ExamDayHint title={`Am Wochenende: ${item.title}, ${formatExamDate(item.date)}${item.time ? `, ${item.time} Uhr` : ''}`} subjectColorVar={examColor(item)} />
              </button>
            ))}
          </div>
        )}
        {shownIdeas && (
          <PlanningIdeasNotice
            ideas={shownIdeas}
            onClose={() => setClosedIdeas((s) => new Set([...s, `${weekId}|${shownIdeas.reflectionId}`]))}
            onHide={() => {
              void hidePlanningIdeas(db, shownIdeas.fromWeekId).then(() => setIdeasVersion((v) => v + 1));
            }}
          />
        )}
        <div className="planner__tools" role="toolbar" aria-label="Planen">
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
          <button type="button" className="tool-btn" data-action="week-review" onClick={() => setSheet({ type: 'week-review' })}>
            <span aria-hidden="true">📖</span> {REVIEW_UI_TEXTS.button}
          </button>
          <button type="button" className="tool-btn tool-btn--primary" data-action="new" onClick={openCreate}>
            <span aria-hidden="true">➕</span> Neuer Eintrag
          </button>
        </div>
      </div>

      {state.status === 'error' && (
        <p className="planner__note" role="alert">
          Dein Plan konnte gerade nicht geladen werden. Lade die Seite bitte noch einmal neu.
        </p>
      )}

      <div className={`planner__body${showPanel ? ' planner__body--panel' : ''}${showPanel && panelOpen ? ' planner__body--panel-open' : ''}`} ref={rootRef}>
      <div
        className={`planner__grid${hasHeadHints ? ' planner__grid--exam-hints' : ''}`}
        data-status={state.status}
        aria-busy={state.status === 'loading'}
      >
        <WeekGrid
          weekStartIso={state.monday}
          blocks={blocks}
          dayStartMin={bounds.startMinutes}
          dayEndMin={bounds.endMinutes}
          pxPerHour={PX_PER_HOUR}
          todayIso={todayIso}
          selectedId={preview ? null : selectedId}
          sourceId={sourceId}
          renderHeadExtra={renderHeadExtra}
          renderOverlay={renderOverlay}
          onBlockTap={onBlockTap}
          onEmptyTap={onEmptyTap}
        />
      </div>
      {showPanel && (
        <UnscheduledPanel
          groups={hw.unscheduled}
          count={hw.unscheduledCount}
          examGroups={examPanelGroups}
          open={panelOpen}
          onToggle={togglePanel}
          onOpen={openPackage}
          draggingId={draggingPackageId}
        />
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

      {entrySheet && sheetEntry && (
        <EntrySheet
          key={entrySheet.displaced ? `d-${entrySheet.id}` : 'entry'}
          entry={sheetEntry}
          dates={weekdays}
          bounds={bounds}
          message={entrySheet.message}
          intro={entrySheet.intro}
          doneLabel={entrySheet.displaced ? 'Passt so' : 'Fertig'}
          onApply={(patch) => void onSheetApply(patch)}
          onRemove={() => void onSheetRemove()}
          onClose={closeSheet}
        />
      )}

      {sheet?.type === 'create' && (
        <CreateSheet
          dates={weekdays}
          bounds={bounds}
          initialDate={sheet.date}
          initialStart={sheet.minute}
          message={sheet.message}
          learnMinutes={state.learnMinutes}
          onSubmit={(draft, fallback) => void onCreate(draft, fallback)}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.type === 'hint' && (
        <Sheet
          name="hint"
          variant="dialog"
          title={`💭 ${WEEKDAYS_LONG[view.dates.indexOf(sheet.date)] ?? ''}, ${formatDayMonth(sheet.date)}`}
          onClose={() => setSheet(null)}
        >
          <p className="sheet__text">{hintText(sheet.hint, sheet.date, todayIso, view.dates.indexOf(sheet.date))}</p>
          <p className="sheet__hint-note">Das ist nur eine Frage. Du entscheidest.</p>
          <div className="sheet__actions sheet__actions--stack">
            <button type="button" className="btn btn--primary" onClick={() => setSheet(null)}>
              Ich schau mal
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDismissedHints((s) => new Set([...s, `${sheet.date}|${sheet.hint.code}`]));
                setSheet(null);
              }}
            >
              Ausblenden
            </button>
          </div>
        </Sheet>
      )}

      {packageSheet && sheetInfo && (
        <PackageSheet
          key={packageSheet.displaced ? `d-${packageSheet.packageId}` : packageSheet.packageId}
          info={sheetInfo}
          event={sheetPackageEvent}
          bounds={bounds}
          todayIso={todayIso}
          flow={flow}
          intro={packageSheet.intro}
          doneLabel={packageSheet.displaced ? 'Passt so' : 'Fertig'}
          onClose={closeSheet}
        />
      )}

      {examSheet && examSheetInfo && (
        <ExamPackageSheet
          key={examSheet.displaced ? `d-${examSheet.packageId}` : examSheet.packageId}
          info={examSheetInfo}
          event={examSheetEvent}
          bounds={bounds}
          todayIso={todayIso}
          flow={exFlow}
          preferredMonday={state.monday}
          {...(examSheet.intro ? { intro: examSheet.intro } : {})}
          onFollowUp={() =>
            setSheet({ type: 'exam-add', examId: examSheetInfo.exam.id, intro: 'Noch eine Lerneinheit: Wie soll dein neues Lernpaket heißen?' })
          }
          onNotice={showToast}
          onClose={closeSheet}
        />
      )}

      {sheet?.type === 'exam-add' && examAddExam && (
        <AddPackageSheet
          db={db}
          exam={examAddExam}
          colorVar={examColorVar(examAddExam, ex.subjects)}
          hasPackages
          actions={exActions}
          {...(sheet.intro ? { intro: sheet.intro } : {})}
          onDone={(message) => {
            setSheet(null);
            showToast(`${message} Du findest es bei „Noch einzuplanen“.`);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.type === 'exam-info' && (
        <Sheet name="exam-info" variant="dialog" title={`📝 ${sheet.item.title}`} onClose={() => setSheet(null)}>
          <p className="sheet__text" data-exam-info="">
            {examWhenLine(sheet.item.date, sheet.item.time, todayIso)}
            {sheet.item.time ? '' : ' · Uhrzeit noch unbekannt'}
          </p>
          {sheet.item.time && <p className="sheet__hint-note">Im Kalender steht nur, wann die Arbeit beginnt. Wie lange sie dauert, steht nicht im Plan.</p>}
          <p className="sheet__hint-note">Die Arbeit selbst lässt sich hier nicht verschieben. Deine Lernpakete planst du davor ein.</p>
          <div className="sheet__actions sheet__actions--stack">
            {onOpenExam && (
              <button
                type="button"
                className="btn btn--primary"
                data-action="open-exam"
                onClick={() => {
                  const id = sheet.item.examId;
                  setSheet(null);
                  onOpenExam(id);
                }}
              >
                ✏️ Zu „Arbeiten“
              </button>
            )}
            <button type="button" className="btn" onClick={() => setSheet(null)}>
              Schließen
            </button>
          </div>
        </Sheet>
      )}

      {sheet?.type === 'week-review' && weekId && (
        <WeekReviewSheet weekId={weekId} onClose={() => setSheet(null)} onChanged={() => setIdeasVersion((v) => v + 1)} />
      )}

      {choice && <ChoiceDialog spec={choice.spec} onAnswer={answer} />}
    </section>
  );
}
