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
          </div>
          <span className="wbk-task__status">{STATUS_TEXT[task.status]}</span>
        </li>
      ))}
    </ul>
  );
}
