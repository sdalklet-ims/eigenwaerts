import '../../../styles/exams.css';

export interface RecallNoticeProps {
  /** Text aus früheren eigenen Antworten, kommt von außen. */
  text: string;
  onYes: () => void;
  onNo: () => void;
}

/** Dezenter Hinweis aus den eigenen früheren Antworten. Das Kind entscheidet. */
export function RecallNotice({ text, onYes, onNo }: RecallNoticeProps) {
  return (
    <section className="exam-recall" role="group" aria-label="Erinnerung aus deinem Rückblick">
      <p className="exam-recall__text">
        <span aria-hidden="true">↺ </span>
        {text}
      </p>
      <div className="exam-actions">
        <button type="button" className="onb-btn onb-btn--primary" onClick={onYes}>Ja, probiere ich</button>
        <button type="button" className="onb-btn onb-btn--secondary" onClick={onNo}>Nicht jetzt</button>
      </div>
    </section>
  );
}
