import '../../../styles/weekbook.css';
import { OwnInsightForm } from './OwnInsightForm';

export const INSIGHTS_EMPTY_TEXT = 'Noch nichts zu entdecken. Das ist okay.';

export interface InsightsEmptyProps {
  /** Eigene Entdeckung speichern. Fehlt er, wird das Eingabefeld nicht gezeigt. */
  onAddOwn?: (text: string) => void;
  /** Eigener ruhiger Text. */
  text?: string;
}

/** Leerer Zustand der Entdeckungen mit ruhigem Text und optionalem eigenen Eintrag. */
export function InsightsEmpty({ onAddOwn, text = INSIGHTS_EMPTY_TEXT }: InsightsEmptyProps) {
  return (
    <div className="wbk-empty" data-insights-empty="">
      <p className="wbk-empty__text">{text}</p>
      {onAddOwn ? <OwnInsightForm onSubmit={onAddOwn} /> : null}
    </div>
  );
}
