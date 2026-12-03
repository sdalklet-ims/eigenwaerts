import '../../../styles/weekbook.css';
import { INSIGHT_STATUS_TEXT } from './InsightCard';
import type { InsightStatus, InsightView } from './types';

export interface InsightListProps {
  insights: InsightView[];
  /** Eigene Beschriftung der Status-Marken. */
  statusLabels?: Partial<Record<InsightStatus, string>>;
}

/** Entdeckungen als kurze Zeilen mit Status (Symbol und Text). Ohne Einträge wird nichts gezeigt. */
export function InsightList({ insights, statusLabels }: InsightListProps) {
  if (insights.length === 0) return null;
  return (
    <ul className="wbk-insight-list">
      {insights.map((insight) => (
        <li key={insight.id} className="wbk-insight-list__row">
          <span className="wbk-insight-list__text">{insight.text}</span>
          <span className={`wbk-insight-tag wbk-insight-tag--${insight.status}`}>
            <span aria-hidden="true">{INSIGHT_STATUS_TEXT[insight.status].symbol}</span>{' '}
            {statusLabels?.[insight.status] ?? INSIGHT_STATUS_TEXT[insight.status].label}
          </span>
        </li>
      ))}
    </ul>
  );
}
