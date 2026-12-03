import { useState } from 'react';
import '../../../styles/daily.css';
import { AnimatedCheck } from '../../homework/components/AnimatedCheck';
import { StatusMark } from '../../homework/components/StatusMark';
import { subjectStyle } from '../../homework/components/subjectColor';
import type { DayItemStatus } from './types';

const STATUS_TEXT: Readonly<Record<DayItemStatus, string>> = {
  offen: 'offen',
  angefangen: 'angefangen',
  geschafft: 'geschafft',
};

export interface TaskCheckRowProps {
  title: string;
  /** Fachname als Text, z. B. „Mathe“. */
  subject?: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". Fehlt er, gilt Himmelblau. */
  subjectColorVar?: string;
  /** Dauer in Minuten. null = „Zeit schätzen“. Fehlt der Wert, wird keine Dauer gezeigt. */
  plannedMinutes?: number | null;
  status: DayItemStatus;
  /** true = Pflicht (!), false = freiwillig (+). Fehlt der Wert, wird nichts gezeigt. */
  required?: boolean;
  /** Großer Abhak-Bereich: Tippen hakt ab bzw. nimmt zurück. */
  onToggleDone: () => void;
  /** Fehlt der Wert, erscheint „Bearbeiten“ nicht. */
  onEdit?: () => void;
  /** Fehlt der Wert, erscheint „Verschieben“ nicht. */
  onMove?: () => void;
}

/**
 * Aufgabe als Zeile mit großem Abhak-Bereich. Der Status steht als Symbol und Text,
 * erledigte Zeilen bleiben sichtbar. Das Häkchen zeichnet sich nur nach dem Tippen.
 */
export function TaskCheckRow({
  title,
  subject,
  subjectColorVar,
  plannedMinutes,
  status,
  required,
  onToggleDone,
  onEdit,
  onMove,
}: TaskCheckRowProps) {
  const done = status === 'geschafft';
  // Nur der Tipp in dieser Sitzung zeichnet das Häkchen; schon erledigte Zeilen erscheinen ruhig.
  const [justChecked, setJustChecked] = useState(false);

  const handleToggle = () => {
    setJustChecked(!done);
    onToggleDone();
  };

  const duration =
    plannedMinutes === undefined ? null : plannedMinutes === null ? 'Zeit schätzen' : `${plannedMinutes} Min`;

  return (
    <div className={`daily-task daily-task--${status}`} style={subjectStyle(subjectColorVar)}>
      <button
        type="button"
        className="daily-task__check"
        aria-pressed={done}
        aria-label={`Erledigt: ${title}`}
        onClick={handleToggle}
      >
        <AnimatedCheck checked={done} size={36} animate={justChecked} />
      </button>

      <div className="daily-task__body">
        <p className="daily-task__title">{title}</p>
        <p className="daily-task__meta">
          {subject ? <span>{subject}</span> : null}
          {duration ? <span>{duration}</span> : null}
          {required === undefined ? null : (
            <span className="daily-task__kind">
              <span aria-hidden="true">{required ? '!' : '+'}</span>{' '}
              {required ? 'Pflicht' : 'freiwillig'}
            </span>
          )}
        </p>
        <p className="daily-task__status">
          <StatusMark status={status} size={20} />
          <span>{STATUS_TEXT[status]}</span>
        </p>
      </div>

      {onEdit || onMove ? (
        <div className="daily-task__actions">
          {onEdit ? (
            <button type="button" className="daily-task__btn" aria-label={`Bearbeiten: ${title}`} onClick={onEdit}>
              Bearbeiten
            </button>
          ) : null}
          {onMove ? (
            <button type="button" className="daily-task__btn" aria-label={`Verschieben: ${title}`} onClick={onMove}>
              Verschieben
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
