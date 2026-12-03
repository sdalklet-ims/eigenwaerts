import '../../../styles/weekbook.css';
import { OwnInsightForm } from './OwnInsightForm';

export const INSIGHTS_EMPTY_TEXT = 'Noch nichts zu entdecken. Das ist okay.';

export interface InsightsEmptyProps {
  /** Eigene Entdeckung speichern. Fehlt er, wird das Eingabefeld nicht gezeigt. */
  onAddOwn?: (text: string) => void;
}

/** Leerer Zustand der Entdeckungen mit ruhigem Text und optionalem eigenen Eintrag. */
export function InsightsEmpty({ onAddOwn }: InsightsEmptyProps) {
  return (
    <div className="wbk-empty">
      <p className="wbk-empty__text">{INSIGHTS_EMPTY_TEXT}</p>
      {onAddOwn ? <OwnInsightForm onSubmit={onAddOwn} /> : null}
    </div>
  );
}
