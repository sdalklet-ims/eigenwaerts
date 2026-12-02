import '../../../styles/homework.css';
import '../../../styles/exams.css';

export interface ExamConflictNoticeProps {
  /** Was geändert wurde, z. B. „Der Termin wurde auf Mi 9. Dez verschoben.“ */
  detail: string;
  onAccept: () => void;
  /** Die eigene Planung bleibt unverändert. */
  onKeep: () => void;
}

/**
 * Hinweis auf eine geänderte Klassenarbeit. Gleiche Form wie ConflictNotice (hw-conflict),
 * nur mit dem Wort „Arbeit“. Das Kind entscheidet.
 */
export function ExamConflictNotice({ detail, onAccept, onKeep }: ExamConflictNoticeProps) {
  return (
    <section className="hw-conflict" role="group" aria-label="Änderung zu dieser Arbeit">
      <p className="hw-conflict__text">
        <span aria-hidden="true">↻ </span>
        Zu dieser Arbeit gibt es eine Änderung: {detail}
      </p>
      <div className="hw-conflict__actions">
        <button type="button" className="hw-btn hw-btn--primary" onClick={onAccept}>
          Übernehmen
        </button>
        <button type="button" className="hw-btn" onClick={onKeep}>
          Meins behalten
        </button>
      </div>
    </section>
  );
}
