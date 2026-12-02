// React-Anbindung des Kalender-Controllers.

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { newId } from '../../utils/ids';
import { CalendarController, localIsoDate, type CalendarState } from './state/controller';

export function useWeekCalendar(): { state: CalendarState; controller: CalendarController } {
  const db = useDatabase();
  const controller = useMemo(
    () =>
      new CalendarController(db, {
        clock: () => new Date().toISOString(),
        makeId: newId,
        today: () => localIsoDate(),
      }),
    [db],
  );
  useEffect(() => {
    void controller.init();
  }, [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return { state, controller };
}
