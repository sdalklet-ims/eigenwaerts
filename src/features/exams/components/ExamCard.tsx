import { useId } from 'react';
import '../../../styles/exams.css';
import { subjectStyle } from '../../homework/components/subjectColor';
import { ExamPackageRow } from './ExamPackageRow';
import type { ExamView } from './types';

export interface ExamCardProps {
  exam: ExamView;
  onOpenPackage: (packageId: string) => void;
  /**
   * Lernpaket anlegen. Bei unbekannten Themen heißt der Knopf „Was möchtest du üben?“,
   * bei bekannten „Lernpaket anlegen“.
   */
  onAddPackage?: () => void;
  /** Nur bei bekannten Themen: ein weiteres Thema ergänzen. */
  onAddTopic?: () => void;
  /** Uhrzeit und Themen nachtragen. */
  onEdit?: () => void;
  onReflect?: () => void;
  /** Der Rückblick-Einstieg erscheint nur, wenn dies true ist. */
  reflectionAvailable?: boolean;
  /** Beschriftung des Rückblick-Knopfs (z. B. „Rückblick ansehen“, wenn schon zurückgeschaut wurde). */
  reflectionLabel?: string;
}

/** Klassenarbeit: Fachfarbe im Kopf, sachliche Angaben, Lernpakete. Keine Noten, kein Druck. */
export function ExamCard({
  exam,
  onOpenPackage,
  onAddPackage,
  onAddTopic,
  onEdit,
  onReflect,
  reflectionAvailable = false,
  reflectionLabel = 'Rückblick auf die Arbeit',
}: ExamCardProps) {
  const titleId = useId();
  const topicsId = useId();
  const packagesId = useId();
  const timeText = exam.timeLabel ?? 'Uhrzeit noch nicht bekannt';

  return (
    <article className="exam" style={subjectStyle(exam.subjectColorVar)} aria-labelledby={titleId}>
      <header className="exam__head">
        <p className="exam__subject">
          {exam.subjectSymbol ? <span aria-hidden="true">{exam.subjectSymbol}</span> : null}
          <span>{exam.subject}</span>
        </p>
        <h3 id={titleId} className="exam__title">{exam.title}</h3>
        <p className="exam__when">
          <span>{exam.dateLabel}</span>
          <span className={exam.timeLabel === null ? 'exam__time exam__time--unknown' : 'exam__time'}>
            {timeText}
          </span>
        </p>
        <p className="exam__countdown">{exam.countdownLabel}</p>
      </header>

      <div className="exam__body">
        <section className="exam__section" aria-labelledby={topicsId}>
          <h4 id={topicsId} className="exam__heading">Themen</h4>
          {exam.topicsKnown ? (
            <>
              {exam.topics.length > 0 ? (
                <ul className="exam__topics">
                  {exam.topics.map((topic) => (
                    <li key={topic} className="exam__topic">{topic}</li>
                  ))}
                </ul>
              ) : (
                <p className="exam__hint">Noch keine Themen eingetragen.</p>
              )}
              {onAddTopic ? (
                <div className="exam__actions">
                  <button type="button" className="onb-btn onb-btn--secondary" onClick={onAddTopic}>
                    Thema ergänzen
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <p className="exam__hint">Themen sind noch nicht bekannt.</p>
              {onAddPackage ? (
                <div className="exam__actions">
                  <button type="button" className="onb-btn onb-btn--secondary" data-action="add-package" onClick={onAddPackage}>
                    Was möchtest du üben?
                  </button>
                </div>
              ) : null}
            </>
          )}
        </section>

        <section className="exam__section" aria-labelledby={packagesId}>
          <h4 id={packagesId} className="exam__heading">Lernpakete</h4>
          {exam.packages.length > 0 ? (
            <ul className="exam__packages">
              {exam.packages.map((pkg) => (
                <li key={pkg.id}>
                  <ExamPackageRow pkg={pkg} onOpen={onOpenPackage} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="exam__hint">Noch kein Lernpaket angelegt.</p>
          )}
          {exam.topicsKnown && onAddPackage ? (
            <div className="exam__actions">
              <button type="button" className="onb-btn onb-btn--secondary" data-action="add-package" onClick={onAddPackage}>
                Lernpaket anlegen
              </button>
            </div>
          ) : null}
          {exam.progressText ? <p className="exam__progress">{exam.progressText}</p> : null}
        </section>

        {onEdit || (reflectionAvailable && onReflect) ? (
          <div className="exam__actions">
            {onEdit ? (
              <button type="button" className="onb-btn onb-btn--quiet" data-action="edit-exam" onClick={onEdit}>
                Angaben ergänzen
              </button>
            ) : null}
            {reflectionAvailable && onReflect ? (
              <button type="button" className="onb-btn onb-btn--quiet" data-action="reflect" onClick={onReflect}>
                {reflectionLabel}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
