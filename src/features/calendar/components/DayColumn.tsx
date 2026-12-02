import { CalendarBlock } from './CalendarBlock';
import { formatDayMonth, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './format';
import { bodyHeightPx, layoutDay } from './layout';
import type { GridBlock, GridDayIndex } from './types';

/** Raster für Tipp auf leere Fläche: 15 Minuten. */
const SNAP_MIN = 15;

export interface DayColumnProps {
  dayIndex: GridDayIndex;
  /** Datum des Tages als JJJJ-MM-TT. */
  dateIso: string;
  isToday: boolean;
  /** Nur die Blöcke dieses Tages. */
  blocks: GridBlock[];
  dayStartMin: number;
  dayEndMin: number;
  pxPerHour: number;
  onBlockTap?: (id: string) => void;
  onEmptyTap?: (dayIndex: GridDayIndex, minute: number) => void;
}

export function DayColumn({
  dayIndex,
  dateIso,
  isToday,
  blocks,
  dayStartMin,
  dayEndMin,
  pxPerHour,
  onBlockTap,
  onEmptyTap,
}: DayColumnProps) {
  const dayName = WEEKDAYS_LONG[dayIndex] ?? '';
  const dateLabel = formatDayMonth(dateIso);
  const bodyH = bodyHeightPx(dayStartMin, dayEndMin, pxPerHour);
  const placed = layoutDay(blocks, dayStartMin, dayEndMin, pxPerHour);

  const handleBodyClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (!onEmptyTap) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const raw = dayStartMin + (y / pxPerHour) * 60;
    const snapped = Math.floor(raw / SNAP_MIN) * SNAP_MIN;
    const latest = Math.max(dayStartMin, dayEndMin - SNAP_MIN);
    onEmptyTap(dayIndex, Math.min(Math.max(snapped, dayStartMin), latest));
  };

  const classes = ['cal-col'];
  if (isToday) classes.push('cal-col--today');

  return (
    <div
      className={classes.join(' ')}
      role="group"
      aria-label={`${dayName}, ${dateLabel}${isToday ? ', heute' : ''}`}
    >
      <div className="cal-col__head" aria-current={isToday ? 'date' : undefined}>
        <span className="cal-col__name">{WEEKDAYS_SHORT[dayIndex]}</span>
        <span className="cal-col__date">{dateLabel}</span>
        {isToday && <span className="cal-col__today">Heute</span>}
      </div>
      <div
        className={`cal-col__body${onEmptyTap ? ' cal-col__body--tappable' : ''}`}
        style={{ height: bodyH }}
        onClick={handleBodyClick}
      >
        {placed.map(({ block, placement }) => (
          <CalendarBlock
            key={block.id}
            block={block}
            placement={placement}
            dayName={dayName}
            nested={block.parentId != null && placement.zIndex === 3}
            onTap={onBlockTap}
          />
        ))}
      </div>
    </div>
  );
}
