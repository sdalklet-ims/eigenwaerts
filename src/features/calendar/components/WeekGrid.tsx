import type { CSSProperties, ReactNode } from 'react';
import '../../../styles/calendar.css';
import { addDaysIso } from './format';
import { DayColumn } from './DayColumn';
import { TimeAxis } from './TimeAxis';
import type { GridBlock, GridDayIndex } from './types';

const DAY_INDICES: readonly GridDayIndex[] = [0, 1, 2, 3, 4];

export interface WeekGridProps {
  /** Montag der angezeigten Woche als JJJJ-MM-TT. */
  weekStartIso: string;
  blocks: GridBlock[];
  /** Sichtbarer Tagesbeginn in Minuten ab Mitternacht, z. B. 480 für 08:00. */
  dayStartMin: number;
  /** Sichtbares Tagesende in Minuten ab Mitternacht, z. B. 1080 für 18:00. */
  dayEndMin: number;
  /** Höhe einer Stunde in px. Default 80. */
  pxPerHour?: number;
  /** Heutiges Datum als JJJJ-MM-TT; markiert die passende Spalte. */
  todayIso?: string;
  selectedId?: string | null;
  sourceId?: string | null;
  /** Zusatz im Tageskopf je Tag. */
  renderHeadExtra?: (dayIndex: GridDayIndex) => ReactNode;
  /** Überlagerung im Tageskörper je Tag. */
  renderOverlay?: (dayIndex: GridDayIndex) => ReactNode;
  onBlockTap?: (id: string) => void;
  /** Tipp auf leere Fläche; minute ist auf 15 Minuten gerundet. */
  onEmptyTap?: (dayIndex: GridDayIndex, minute: number) => void;
}

/** Wochenraster Montag bis Freitag. Vertikal scrollbar, Tageskopf bleibt sichtbar. */
export function WeekGrid({
  weekStartIso,
  blocks,
  dayStartMin,
  dayEndMin,
  pxPerHour = 80,
  todayIso,
  selectedId,
  sourceId,
  renderHeadExtra,
  renderOverlay,
  onBlockTap,
  onEmptyTap,
}: WeekGridProps) {
  const blocksByDay: GridBlock[][] = [[], [], [], [], []];
  for (const block of blocks) {
    blocksByDay[block.dayIndex]?.push(block);
  }

  const gridStyle = { '--px-per-hour': pxPerHour } as CSSProperties;

  return (
    <div className="cal" style={gridStyle}>
      <div className="cal__scroll">
        <div className="cal__grid" role="group" aria-label="Wochenplan, Montag bis Freitag">
          <TimeAxis dayStartMin={dayStartMin} dayEndMin={dayEndMin} pxPerHour={pxPerHour} />
          {DAY_INDICES.map((dayIndex) => {
            const dateIso = addDaysIso(weekStartIso, dayIndex) ?? '';
            return (
              <DayColumn
                key={dayIndex}
                dayIndex={dayIndex}
                dateIso={dateIso}
                isToday={todayIso !== undefined && dateIso === todayIso}
                blocks={blocksByDay[dayIndex] ?? []}
                dayStartMin={dayStartMin}
                dayEndMin={dayEndMin}
                pxPerHour={pxPerHour}
                selectedId={selectedId}
                sourceId={sourceId}
                headExtra={renderHeadExtra?.(dayIndex)}
                overlay={renderOverlay?.(dayIndex)}
                onBlockTap={onBlockTap}
                onEmptyTap={onEmptyTap}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
