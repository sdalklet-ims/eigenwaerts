// Ideen der Vorwoche bei der Montagsplanung (§18): ruhiger Hinweis, nur zur Erinnerung.
// „Schließen“ blendet ihn für jetzt aus, „Nicht mehr zeigen“ merkt es sich (showInPlanning).
// Es wird nichts automatisch geplant.

import '../../../styles/weekbook.css';
import { PLANNING_IDEAS_TEXTS, PLANNING_IDEAS_UI_TEXTS, type PlanningIdeas } from '../logic';

export interface PlanningIdeasNoticeProps {
  ideas: PlanningIdeas;
  onClose: () => void;
  onHide: () => void;
}

export function PlanningIdeasNotice({ ideas, onClose, onHide }: PlanningIdeasNoticeProps) {
  return (
    <aside className="wbk-ideas" aria-label={PLANNING_IDEAS_TEXTS.title} data-planning-ideas={ideas.fromWeekId}>
      <div className="wbk-ideas__body">
        <p className="wbk-ideas__lead">
          <span aria-hidden="true">💭</span> {PLANNING_IDEAS_UI_TEXTS.lead}
        </p>
        <ul className="wbk-ideas__list">
          {ideas.ideas.map((idea) => (
            <li key={idea.id} data-idea={idea.id}>
              {idea.label}
            </li>
          ))}
        </ul>
        <p className="wbk-ideas__hint">{PLANNING_IDEAS_TEXTS.hint}</p>
      </div>
      <div className="wbk-ideas__actions">
        <button type="button" className="wbk-btn wbk-btn--quiet" data-action="ideas-hide" onClick={onHide}>
          {PLANNING_IDEAS_TEXTS.hide}
        </button>
        <button type="button" className="wbk-btn" data-action="ideas-close" onClick={onClose}>
          {PLANNING_IDEAS_UI_TEXTS.close}
        </button>
      </div>
    </aside>
  );
}
