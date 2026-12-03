import '../../../styles/daily.css';
import { ProgressLine } from '../../homework/components/StatusNotices';
import type { DayProgressLine } from './types';

export const PACKAGES_HINT = 'Pakete können unterschiedlich groß sein.';

export interface DayProgressProps {
  lines: DayProgressLine[];
  /** false blendet den Hinweis „Pakete können unterschiedlich groß sein.“ aus. */
  showHint?: boolean;
  /** Eigener Hinweistext. */
  hintText?: string;
}

/** Sachliche Fortschrittszeilen des Tages, z. B. „3 von 5 Mathepaketen geschafft“. */
export function DayProgress({ lines, showHint = true, hintText = PACKAGES_HINT }: DayProgressProps) {
  if (lines.length === 0 && !showHint) return null;

  return (
    <section className="daily-progress" aria-label="Fortschritt heute">
      {lines.map((line) => (
        <ProgressLine key={line.id} text={line.text} status={line.status} />
      ))}
      {showHint ? <p className="daily-progress__hint">{hintText}</p> : null}
    </section>
  );
}
