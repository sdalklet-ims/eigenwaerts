import { useId, type CSSProperties } from 'react';
import '../../../styles/onboarding.css';
import { ColorSwatches, PASTEL_COLOR_OPTIONS, type ColorOption } from './ColorSwatches';
import { DEFAULT_RATING_LABELS, SmileyScale, type SmileyValue } from './SmileyScale';

export interface SubjectRatingRowProps {
  name: string;
  rating: SmileyValue | null;
  onRating: (value: SmileyValue) => void;
  /** Token aus tokens.css, z. B. '--color-sage'. */
  colorToken: string | null;
  onColor: (token: string) => void;
  colorOptions?: ColorOption[];
  labels?: [string, string, string];
  /** Fehlt der Wert, erscheint kein „Entfernen“ (nur für eigene Fächer nutzen). */
  onRemove?: () => void;
}

/** Ein Fach mit Selbsteinschätzung und Farbe. */
export function SubjectRatingRow({
  name,
  rating,
  onRating,
  colorToken,
  onColor,
  colorOptions = PASTEL_COLOR_OPTIONS,
  labels = DEFAULT_RATING_LABELS,
  onRemove,
}: SubjectRatingRowProps) {
  const ratingName = useId();
  const headStyle: CSSProperties | undefined = colorToken
    ? ({ '--subject-color': `var(${colorToken})` } as CSSProperties)
    : undefined;

  return (
    <article className="onb-subject">
      <div className="onb-subject__head" style={headStyle}>
        <h3 className="onb-subject__name">{name}</h3>
        {onRemove ? (
          <button type="button" className="onb-btn onb-btn--text" aria-label={`${name} entfernen`} onClick={onRemove}>
            Entfernen
          </button>
        ) : null}
      </div>
      <div className="onb-subject__body">
        <SmileyScale
          compact
          name={ratingName}
          value={rating}
          onChange={onRating}
          labels={labels}
          groupLabel={`Wie gern magst du ${name}?`}
        />
        <div className="onb-subject__color">
          <p className="onb-subject__label" aria-hidden="true">
            Farbe
          </p>
          <ColorSwatches
            compact
            options={colorOptions}
            value={colorToken}
            onChange={onColor}
            groupLabel={`Farbe für ${name}`}
          />
        </div>
      </div>
    </article>
  );
}
