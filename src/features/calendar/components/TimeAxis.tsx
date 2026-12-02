import { formatMinute } from './format';
import { bodyHeightPx } from './layout';

export interface TimeAxisProps {
  dayStartMin: number;
  dayEndMin: number;
  pxPerHour: number;
}

/** Stundenbeschriftung links neben dem Raster. Der Kopfbereich hält die Höhe der Tageskopfzeile. */
export function TimeAxis({ dayStartMin, dayEndMin, pxPerHour }: TimeAxisProps) {
  const bodyH = bodyHeightPx(dayStartMin, dayEndMin, pxPerHour);
  const hours: number[] = [];
  for (let m = Math.ceil(dayStartMin / 60) * 60; m <= dayEndMin; m += 60) {
    hours.push(m);
  }

  return (
    <div className="cal-axis" aria-hidden="true">
      <div className="cal-axis__head" />
      <div className="cal-axis__body" style={{ height: bodyH }}>
        {hours.map((m) => (
          <span
            key={m}
            className="cal-axis__label"
            style={{ top: (m - dayStartMin) / 60 * pxPerHour }}
          >
            {formatMinute(m)}
          </span>
        ))}
      </div>
    </div>
  );
}
