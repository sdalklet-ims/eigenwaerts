import '../../../styles/exams.css';
import { StatusMark } from '../../homework/components/StatusMark';
import { SELF_ASSESSMENT_FACES, SELF_ASSESSMENT_TEXT } from './labels';
import type { ExamPackageView } from './types';

const STATUS_TEXT: Readonly<Record<ExamPackageView['status'], string>> = {
  offen: 'offen',
  angefangen: 'angefangen',
  geschafft: 'geschafft',
};

export interface ExamPackageRowProps {
  pkg: ExamPackageView;
  onOpen: (packageId: string) => void;
}

/**
 * Lernpaket als flächige Karte in Fachfarbe (erbt --subject-color aus der Klassenarbeit).
 * Status steht als Symbol plus Text, die Selbsteinschätzung als Smiley plus Text.
 */
export function ExamPackageRow({ pkg, onOpen }: ExamPackageRowProps) {
  const time = pkg.plannedMinutes === null ? 'Zeit schätzen' : `${pkg.plannedMinutes} Min`;
  const scheduled = pkg.scheduledLabel ? `Eingeplant: ${pkg.scheduledLabel}` : null;
  const assessment = pkg.selfAssessment ? SELF_ASSESSMENT_TEXT[pkg.selfAssessment] : null;
  const ariaLabel = [
    pkg.title,
    pkg.topics.length > 0 ? `Themen: ${pkg.topics.join(', ')}` : null,
    time,
    STATUS_TEXT[pkg.status],
    scheduled,
    pkg.selfAssessment && assessment ? `Letzte Einschätzung: ${assessment}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      className={`exam-pkg exam-pkg--${pkg.status}`}
      data-package-id={pkg.id}
      aria-label={ariaLabel}
      onClick={() => onOpen(pkg.id)}
    >
      <span className="exam-pkg__title" aria-hidden="true">{pkg.title}</span>
      {pkg.topics.length > 0 ? (
        <span className="exam-pkg__topics" aria-hidden="true">
          {pkg.topics.map((topic) => (
            <span key={topic} className="exam-pkg__topic">{topic}</span>
          ))}
        </span>
      ) : null}
      <span className="exam-pkg__meta" aria-hidden="true">
        <span className="exam-pkg__time">{time}</span>
        <span className="exam-pkg__status">
          <StatusMark status={pkg.status} size={20} />
          {STATUS_TEXT[pkg.status]}
        </span>
        {pkg.selfAssessment && assessment ? (
          <span className="exam-pkg__assess">
            <span className="exam-pkg__face">{SELF_ASSESSMENT_FACES[pkg.selfAssessment]}</span>
            {assessment}
          </span>
        ) : null}
      </span>
      {scheduled ? <span className="exam-pkg__scheduled" aria-hidden="true">{scheduled}</span> : null}
    </button>
  );
}
