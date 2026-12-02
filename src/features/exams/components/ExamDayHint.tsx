import '../../../styles/exams.css';
import { subjectStyle } from '../../homework/components/subjectColor';

export interface ExamDayHintProps {
  /** Name der Arbeit, z. B. „Mathearbeit“. */
  title: string;
  /** Fachfarbe als CSS-Variable aus tokens.css. */
  subjectColorVar?: string;
}

/** Kleine Chip-Zeile im Tageskopf. Ohne Uhrzeit, rein informativ. */
export function ExamDayHint({ title, subjectColorVar }: ExamDayHintProps) {
  return (
    <span
      className="exam-chip"
      role="note"
      aria-label={`Klassenarbeit: ${title}, ohne Uhrzeit`}
      style={subjectColorVar ? subjectStyle(subjectColorVar) : undefined}
    >
      <span aria-hidden="true">✏️</span>
      <span>{title}</span>
    </span>
  );
}
