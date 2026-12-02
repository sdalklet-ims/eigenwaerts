import { useId } from 'react';
import '../../../styles/homework.css';
import { PackageChip } from './PackageChip';
import { PageStrip } from './PageStrip';
import { subjectStyle } from './subjectColor';
import type { TaskView } from './types';

export interface TaskCardProps {
  task: TaskView;
  /** Kontrolliert: ist der Bereich „Aufteilen“ gerade offen. */
  splitOpen: boolean;
  onToggleSplit: (taskId: string) => void;
  /** Seiten, nach denen geschnitten ist (siehe PageStrip). */
  cutsAfter?: readonly number[];
  disabledAfter?: Readonly<Record<number, string>>;
  onCut: (taskId: string, afterPage: number) => void;
  onJoin: (taskId: string, afterPage: number) => void;
  onOpenPackage: (packageId: string) => void;
}

/** Aufgabe mit Beschreibung, Material, Abgabe, Paketen und dem Bereich „Aufteilen“. */
export function TaskCard({
  task,
  splitOpen,
  onToggleSplit,
  cutsAfter = [],
  disabledAfter,
  onCut,
  onJoin,
  onOpenPackage,
}: TaskCardProps) {
  const titleId = useId();
  const stripId = useId();

  return (
    <article className="hw-task" style={subjectStyle(task.subjectColorVar)} aria-labelledby={titleId}>
      <h4 id={titleId} className="hw-task__title">
        {task.description}
      </h4>
      {task.material ? (
        <p className="hw-task__meta">
          <span className="hw-task__key">Material:</span> {task.material}
        </p>
      ) : null}
      {task.dueLabel ? <p className="hw-task__meta">Abgabe: {task.dueLabel}</p> : null}

      {task.packages.length > 0 ? (
        <ul className="hw-task__packages" aria-label={`Pakete: ${task.description}`}>
          {task.packages.map((pkg) => (
            <li key={pkg.id}>
              <PackageChip pkg={pkg} onOpen={onOpenPackage} />
            </li>
          ))}
        </ul>
      ) : null}

      {/* Aufteilen nur, wenn es mindestens eine Trennstelle gibt (zwei oder mehr Seiten). */}
      {task.pages.length >= 2 ? (
      <div className="hw-task__actions">
        <button
          type="button"
          className="hw-task__split"
          aria-expanded={splitOpen}
          aria-controls={stripId}
          onClick={() => onToggleSplit(task.id)}
        >
          ✂ Aufteilen
        </button>
      </div>
      ) : null}

      {splitOpen && task.pages.length >= 2 ? (
        <div id={stripId} className="hw-task__strip">
          <PageStrip
            pages={task.pages}
            cutsAfter={cutsAfter}
            disabledAfter={disabledAfter}
            onCut={(afterPage) => onCut(task.id, afterPage)}
            onJoin={(afterPage) => onJoin(task.id, afterPage)}
          />
        </div>
      ) : null}
    </article>
  );
}
