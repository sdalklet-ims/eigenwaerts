import { useId } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';
import { SmileyScale, type SmileyValue } from '../../onboarding/components/SmileyScale';
import { SELF_ASSESSMENT_LABELS } from './labels';

export interface SelfAssessmentCardProps {
  value: SmileyValue | null;
  onChange: (value: SmileyValue) => void;
  onSkip: () => void;
  /** Angebot „Lerneinheit einplanen“. Erscheint nur nach 😕 oder 😐. */
  offerFollowUp?: boolean;
  onAcceptFollowUp?: () => void;
  onDeclineFollowUp?: () => void;
}

/** Selbsteinschätzung zu einer Arbeit. Eigene Einschätzung, kein Test, immer überspringbar. */
export function SelfAssessmentCard({
  value,
  onChange,
  onSkip,
  offerFollowUp = false,
  onAcceptFollowUp,
  onDeclineFollowUp,
}: SelfAssessmentCardProps) {
  const headingId = useId();
  const groupName = useId();
  const showFollowUp = offerFollowUp && (value === 1 || value === 3);

  return (
    <section className="exam-assess" aria-labelledby={headingId}>
      <h3 id={headingId} className="exam-assess__question">Wie sicher fühlst du dich jetzt?</h3>
      <SmileyScale
        value={value}
        onChange={onChange}
        labels={SELF_ASSESSMENT_LABELS}
        name={groupName}
        groupLabel="Wie sicher fühlst du dich jetzt?"
      />
      <p className="exam-assess__hint">Das ist deine eigene Einschätzung, kein Test.</p>

      {showFollowUp ? (
        <div className="exam-assess__follow" role="group" aria-label="Lerneinheit einplanen">
          <p className="exam-assess__follow-text">
            <span aria-hidden="true">📅 </span>
            Möchtest du noch eine Lerneinheit einplanen?
          </p>
          <div className="exam-actions">
            <button type="button" className="onb-btn onb-btn--primary" onClick={onAcceptFollowUp}>
              Ja, einplanen
            </button>
            <button type="button" className="onb-btn onb-btn--secondary" onClick={onDeclineFollowUp}>
              Nicht jetzt
            </button>
          </div>
        </div>
      ) : null}

      <div className="exam-actions">
        <button type="button" className="onb-btn onb-btn--quiet" onClick={onSkip}>
          Überspringen
        </button>
      </div>
    </section>
  );
}
