import type { ReactNode } from 'react';
import { CalendarBlock } from './CalendarBlock';
import { formatDayMonth, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './format';
import { bodyHeightPx, layoutDay, type Placement } from './layout';
import type { GridBlock, GridDayIndex } from './types';
import { HANDLE_HIT_PX, handleHitArea } from '../interaction/geometry';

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
  /** Ausgewählter Block: bekommt Griffe oben/unten. */
  selectedId?: string | null;
  /** Block, der gerade gezogen wird (bleibt blass an seinem Platz). */
  sourceId?: string | null;
  /** Zusätzliche Inhalte im Tageskopf (z. B. Planungshinweis). */
  headExtra?: ReactNode;
  /** Überlagerung im Tageskörper (z. B. Zielposition beim Ziehen). */
  overlay?: ReactNode;
  onBlockTap?: (id: string) => void;
  onEmptyTap?: (dayIndex: GridDayIndex, minute: number) => void;
}

/** Sichtbarer Griff sitzt knapp außerhalb der Blockkante, damit er keinen Text verdeckt. */
const GRIP_OFFSET_PX = 8;

/** Griffe mit großer, unsichtbarer Trefferfläche; bei kurzen Blöcken liegt sie ganz außerhalb. */
function ResizeHandles({ id, title, placement }: { id: string; title: string; placement: Placement }) {
  const { inward, outward } = handleHitArea(placement.height);
  const common = { left: placement.left, width: placement.width, height: HANDLE_HIT_PX };
  return (
    <>
      <div
        className="cal-handle cal-handle--start"
        data-resize-handle="start"
        data-block-id={id}
        style={{ ...common, top: placement.top - outward, '--grip-at': `${outward - GRIP_OFFSET_PX}px` } as React.CSSProperties}
        aria-hidden="true"
        title={`Beginn von ${title} ziehen`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="cal-handle__grip" />
      </div>
      <div
        className="cal-handle cal-handle--end"
        data-resize-handle="end"
        data-block-id={id}
        style={{ ...common, top: placement.top + placement.height - inward, '--grip-at': `${inward + GRIP_OFFSET_PX}px` } as React.CSSProperties}
        aria-hidden="true"
        title={`Ende von ${title} ziehen`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="cal-handle__grip" />
      </div>
    </>
  );
}

export function DayColumn({
  dayIndex,
  dateIso,
  isToday,
  blocks,
  dayStartMin,
  dayEndMin,
  pxPerHour,
  selectedId = null,
  sourceId = null,
  headExtra,
  overlay,
  onBlockTap,
  onEmptyTap,
}: DayColumnProps) {
  const dayName = WEEKDAYS_LONG[dayIndex] ?? '';
  const dateLabel = formatDayMonth(dateIso);
  const bodyH = bodyHeightPx(dayStartMin, dayEndMin, pxPerHour);
  const placed = layoutDay(blocks, dayStartMin, dayEndMin, pxPerHour);
  const selected = placed.find((p) => p.block.id === selectedId) ?? null;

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
        {headExtra}
      </div>
      <div
        className={`cal-col__body${onEmptyTap ? ' cal-col__body--tappable' : ''}`}
        style={{ height: bodyH }}
        data-day-body=""
        data-day-index={dayIndex}
        onClick={handleBodyClick}
      >
        {placed.map(({ block, placement }) => (
          <CalendarBlock
            key={block.id}
            block={block}
            placement={placement}
            dayName={dayName}
            nested={block.parentId != null && placement.zIndex === 3}
            selected={block.id === selectedId}
            source={block.id === sourceId}
            onTap={onBlockTap}
          />
        ))}
        {selected && selected.block.id !== sourceId && selected.block.resizable !== false && (
          <ResizeHandles id={selected.block.id} title={selected.block.title} placement={selected.placement} />
        )}
        {overlay}
      </div>
    </div>
  );
}
