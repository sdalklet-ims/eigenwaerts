import '../../../styles/calendar.css';
import { addDaysIso, formatDayMonth, isoWeekNumber } from './format';

/** Titel wie „KW 49 · 30. Nov – 4. Dez“ (Montag bis Freitag). */
export function formatWeekTitle(weekStartIso: string): string {
  const week = isoWeekNumber(weekStartIso);
  const friday = addDaysIso(weekStartIso, 4);
  if (week === null || friday === null) return 'Woche';
  return `KW ${week} · ${formatDayMonth(weekStartIso)} – ${formatDayMonth(friday)}`;
}

export interface WeekHeaderProps {
  /** Montag der angezeigten Woche als JJJJ-MM-TT. */
  weekStartIso: string;
  onPrevWeek: () => void;
  onThisWeek: () => void;
  onNextWeek: () => void;
}

export function WeekHeader({ weekStartIso, onPrevWeek, onThisWeek, onNextWeek }: WeekHeaderProps) {
  return (
    <header className="cal-week-header">
      <h2 className="cal-week-header__title" aria-live="polite">
        {formatWeekTitle(weekStartIso)}
      </h2>
      <div className="cal-week-header__nav">
        <button type="button" className="cal-week-header__btn" onClick={onPrevWeek}>
          Vorherige Woche
        </button>
        <button
          type="button"
          className="cal-week-header__btn cal-week-header__btn--primary"
          onClick={onThisWeek}
        >
          Diese Woche
        </button>
        <button type="button" className="cal-week-header__btn" onClick={onNextWeek}>
          Nächste Woche
        </button>
      </div>
    </header>
  );
}
