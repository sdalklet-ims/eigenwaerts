import { useId, type ReactNode } from 'react';
import '../../../styles/homework.css';
import { TaskCard } from './TaskCard';
import { subjectStyle } from './subjectColor';
import type { TaskView } from './types';

export interface SubjectGroupProps {
  subject: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". */
  subjectColorVar: string;
  subjectSymbol?: string;
  tasks: readonly TaskView[];
  /** IDs der Aufgaben, deren Bereich „Aufteilen“ offen ist. */
  openSplitIds?: readonly string[];
  /** Geschnittene Seiten je Aufgaben-ID. */
  cutsByTask?: Readonly<Record<string, readonly number[]>>;
  /** Gesperrte Trennstellen je Aufgaben-ID. */
  disabledByTask?: Readonly<Record<string, Readonly<Record<number, string>>>>;
  onToggleSplit: (taskId: string) => void;
  onCut: (taskId: string, afterPage: number) => void;
  onJoin: (taskId: string, afterPage: number) => void;
  onOpenPackage: (packageId: string) => void;
  /** Optional unter dem Fachnamen, z. B. sachliche Fortschrittszeilen. */
  summary?: ReactNode;
}

/** Fach mit Farbband, darunter getrennt „Pflicht“ und „Freiwillig“. */
export function SubjectGroup({
  subject,
  subjectColorVar,
  subjectSymbol,
  tasks,
  openSplitIds = [],
  cutsByTask = {},
  disabledByTask = {},
  onToggleSplit,
  onCut,
  onJoin,
  onOpenPackage,
  summary,
}: SubjectGroupProps) {
  const headingId = useId();
  const required = tasks.filter((task) => task.required);
  const optional = tasks.filter((task) => !task.required);

  const renderSection = (kind: 'Pflicht' | 'Freiwillig', symbol: string, list: readonly TaskView[]) => {
    if (list.length === 0) return null;
    return (
      <section className="hw-subject__section" aria-label={kind}>
        <h3 className="hw-subject__kind">
          <span className="hw-subject__kind-symbol" aria-hidden="true">
            {symbol}
          </span>
          {kind}
        </h3>
        <ul className="hw-subject__list">
          {list.map((task) => (
            <li key={task.id}>
              <TaskCard
                task={task}
                splitOpen={openSplitIds.includes(task.id)}
                onToggleSplit={onToggleSplit}
                cutsAfter={cutsByTask[task.id] ?? []}
                disabledAfter={disabledByTask[task.id]}
                onCut={onCut}
                onJoin={onJoin}
                onOpenPackage={onOpenPackage}
              />
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <section className="hw-subject" style={subjectStyle(subjectColorVar)} aria-labelledby={headingId}>
      <h2 id={headingId} className="hw-subject__title">
        {subjectSymbol ? <span aria-hidden="true">{subjectSymbol} </span> : null}
        {subject}
      </h2>
      {summary ? <div className="hw-subject__summary">{summary}</div> : null}
      <div className="hw-subject__body">
        {renderSection('Pflicht', '!', required)}
        {renderSection('Freiwillig', '+', optional)}
      </div>
    </section>
  );
}
