import '../../../styles/weekbook.css';
import { colorStyle } from './format';
import { STATUS_TEXT, StatusSymbol } from './symbols';
import type { WeekTaskView } from './types';

export interface TaskListProps {
  tasks: WeekTaskView[];
  /** Text bei leerer Liste. Fehlt er, wird bei leerer Liste nichts gezeigt. */
  emptyText?: string;
}

/** Aufgaben der Woche mit Status als Symbol und Text. Erledigte bleiben sichtbar. */
export function TaskList({ tasks, emptyText }: TaskListProps) {
  if (tasks.length === 0) {
    return emptyText ? <p className="wbk-tasks__empty">{emptyText}</p> : null;
  }
  return (
    <ul className="wbk-tasks">
      {tasks.map((task) => (
        <li
          key={task.id}
          data-task={task.id}
          className={`wbk-task wbk-task--${task.status}`}
          style={colorStyle(task.subjectColorVar)}
        >
          <StatusSymbol status={task.status} />
          <div className="wbk-task__body">
            <p className="wbk-task__title">{task.title}</p>
            <p className="wbk-task__meta">
              {task.subject ? <span>{task.subject}</span> : null}
              {task.required === undefined ? null : (
                <span>
                  <span aria-hidden="true">{task.required ? '!' : '+'}</span>{' '}
                  {task.required ? 'Pflicht' : 'freiwillig'}
                </span>
              )}
              {task.dateLabel ? <span>{task.dateLabel}</span> : null}
            </p>
            {task.notes && task.notes.length > 0 ? (
              <p className="wbk-task__notes">
                {task.notes.map((note) => (
                  <span key={note}>{note}</span>
                ))}
              </p>
            ) : null}
            {task.packages && task.packages.length > 0 ? (
              <ul className="wbk-task__packages">
                {task.packages.map((pkg) => (
                  <li key={pkg.id} className={`wbk-pkg wbk-pkg--${pkg.status}`} data-package={pkg.id}>
                    <StatusSymbol status={pkg.status} size={18} />
                    <span className="wbk-pkg__body">
                      <span className="wbk-pkg__title">{pkg.title}</span>
                      {pkg.detail ? <span className="wbk-pkg__detail">{pkg.detail}</span> : null}
                    </span>
                    <span className="wbk-pkg__status">{STATUS_TEXT[pkg.status]}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <span className="wbk-task__status">{STATUS_TEXT[task.status]}</span>
        </li>
      ))}
    </ul>
  );
}
