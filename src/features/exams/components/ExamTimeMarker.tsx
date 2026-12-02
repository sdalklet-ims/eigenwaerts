import '../../../styles/exams.css';
import { subjectStyle } from '../../homework/components/subjectColor';

export interface ExamTimeMarkerProps {
  /** Name der Arbeit, z. B. „Mathearbeit“. */
  title: string;
  /** Startzeit, z. B. „08:30“. Keine Endzeit, keine Dauer. */
  timeLabel: string;
  /** Fachfarbe als CSS-Variable aus tokens.css. */
  subjectColorVar?: string;
}

/** Schmale Marke für eine Startzeit im Raster des Kalenders. */
export function ExamTimeMarker({ title, timeLabel, subjectColorVar }: ExamTimeMarkerProps) {
  return (
    <div
      className="exam-marker"
      role="note"
      aria-label={`Klassenarbeit ${title}, Start ${timeLabel}`}
      style={subjectColorVar ? subjectStyle(subjectColorVar) : undefined}
    >
      <span className="exam-marker__icon" aria-hidden="true">✏️</span>
      <span className="exam-marker__title">{title}</span>
      <span className="exam-marker__time" aria-hidden="true">{timeLabel}</span>
    </div>
  );
}
