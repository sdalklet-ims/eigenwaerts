import { useId, type CSSProperties } from 'react';
import '../../../styles/weekbook.css';
import { barPercent, colorStyle, formatMinutes } from './format';
import type { WeekPlaceCountView, WeekSummaryView } from './types';

export const WEEK_SUMMARY_EMPTY_TEXT = 'Diese Woche gibt es noch nichts zu zeigen. Das ist okay.';

export interface WeekSummaryProps {
  summary: WeekSummaryView;
  /** Überschrift, Standard „Dein Wochenrückblick“. */
  title?: string;
}

function PlaceList({ places, label }: { places: WeekPlaceCountView[]; label: string }) {
  return (
    <div className="wbk-sum__sub">
      <p className="wbk-sum__sublabel">{label}</p>
      <ul className="wbk-sum__places">
        {places.map((place) => (
          <li key={place.id}>
            {place.label} · {place.count} Mal
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Wochenrückblick als Fortschritt in konkreten Zahlen. Pflicht und freiwillig stehen getrennt,
 * es gibt keine Prozentwerte und keine Wertung. Leere Teile werden weggelassen.
 */
export function WeekSummary({ summary, title = 'Dein Wochenrückblick' }: WeekSummaryProps) {
  const headingId = useId();

  const requiredLine =
    summary.requiredTotal > 0
      ? `${summary.requiredDone} von ${summary.requiredTotal} ${
          summary.requiredTotal === 1 ? 'Pflichtaufgabe' : 'Pflichtaufgaben'
        } geschafft`
      : null;
  const optionalLine =
    summary.optionalDone > 0
      ? `${summary.optionalDone} ${summary.optionalDone === 1 ? 'freiwillige Aufgabe' : 'freiwillige Aufgaben'} geschafft`
      : null;

  const subjects = summary.subjects ?? [];
  const dayCounts = summary.dayCounts ?? [];
  const maxDay = Math.max(0, ...dayCounts.map((day) => day.count));
  const showDays = dayCounts.length > 0 && maxDay > 0;

  const hasPlanned = summary.plannedMinutes !== undefined && summary.plannedMinutes !== null;
  const hasActual = summary.actualMinutes !== undefined && summary.actualMinutes !== null;
  const placesPlanned = summary.placesPlanned ?? [];
  const placesActual = summary.placesActual ?? [];

  const nothing =
    !requiredLine && !optionalLine && subjects.length === 0 && !showDays && !hasPlanned && !hasActual &&
    placesPlanned.length === 0 && placesActual.length === 0;

  return (
    <section className="wbk-sum" aria-labelledby={headingId}>
      <h2 id={headingId} className="wbk-sum__title">{title}</h2>

      {nothing ? (
        <p className="wbk-sum__empty">{WEEK_SUMMARY_EMPTY_TEXT}</p>
      ) : null}

      {requiredLine || optionalLine ? (
        <div className="wbk-sum__lines">
          {requiredLine ? <p className="wbk-sum__line">{requiredLine}</p> : null}
          {optionalLine ? <p className="wbk-sum__line">{optionalLine}</p> : null}
        </div>
      ) : null}

      {subjects.length > 0 ? (
        <div className="wbk-sum__block">
          <h3 className="wbk-sum__h">Fächer</h3>
          <ul className="wbk-sum__subjects">
            {subjects.map((subject) => (
              <li key={subject.id} className="wbk-sum__subject" style={colorStyle(subject.subjectColorVar)}>
                <span className="wbk-sum__swatch" aria-hidden="true" />
                <span className="wbk-sum__subject-name">{subject.subject}</span>
                <span className="wbk-sum__count">
                  {subject.total !== undefined ? `${subject.done} von ${subject.total}` : subject.done}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showDays ? (
        <div className="wbk-sum__block">
          <h3 className="wbk-sum__h">Erledigt pro Tag</h3>
          <ol className="wbk-bars" aria-label="Erledigt pro Tag">
            {dayCounts.map((day) => (
              <li key={day.label} className="wbk-bar" aria-label={`${day.label}: ${day.count}`}>
                <span className="wbk-bar__value" aria-hidden="true">{day.count}</span>
                <span className="wbk-bar__track" aria-hidden="true">
                  <span
                    className="wbk-bar__fill"
                    style={{ '--wbk-h': barPercent(day.count, maxDay) } as CSSProperties}
                  />
                </span>
                <span className="wbk-bar__label" aria-hidden="true">{day.label}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {hasPlanned || hasActual ? (
        <div className="wbk-sum__block">
          <h3 className="wbk-sum__h">Zeit</h3>
          <ul className="wbk-sum__times">
            {hasPlanned ? <li><span className="wbk-sum__sublabel">Dein Plan</span> {formatMinutes(summary.plannedMinutes as number)}</li> : null}
            {hasActual ? <li><span className="wbk-sum__sublabel">Du hast angegeben</span> {formatMinutes(summary.actualMinutes as number)}</li> : null}
          </ul>
        </div>
      ) : null}

      {placesPlanned.length > 0 || placesActual.length > 0 ? (
        <div className="wbk-sum__block">
          <h3 className="wbk-sum__h">Lernorte</h3>
          {placesPlanned.length > 0 ? <PlaceList places={placesPlanned} label="Dein Plan" /> : null}
          {placesActual.length > 0 ? <PlaceList places={placesActual} label="Du hast angegeben" /> : null}
        </div>
      ) : null}
    </section>
  );
}
