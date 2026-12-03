// Wochenrückblick als Sheet (aus dem Wochenkalender-Kopf, Tab „Woche“).

import '../../../styles/weekbook.css';
import type { WeekId } from '../../../types';
import { Sheet } from '../../calendar/ui/Sheet';
import { REVIEW_TEXTS, REVIEW_UI_TEXTS, weekTitle } from '../logic';
import { WeekReviewPanel } from './WeekReviewPanel';

export interface WeekReviewSheetProps {
  weekId: WeekId;
  onClose: () => void;
  onChanged?: () => void;
}

export function WeekReviewSheet({ weekId, onClose, onChanged }: WeekReviewSheetProps) {
  return (
    <Sheet name="wochenrueckblick" title={`📖 ${REVIEW_TEXTS.title}`} onClose={onClose}>
      <p className="wbk-quiet wbk-week-label">{weekTitle(weekId)}</p>
      <WeekReviewPanel weekId={weekId} {...(onChanged ? { onChanged } : {})} />
      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          {REVIEW_UI_TEXTS.close}
        </button>
      </div>
    </Sheet>
  );
}
