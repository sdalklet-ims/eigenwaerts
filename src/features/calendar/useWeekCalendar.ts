// React-Anbindung des Kalender-Controllers. Woche und Aufgaben teilen sich einen
// Controller (und damit den Rueckgaengig-Verlauf), solange die Seite offen ist.

import { useEffect, useSyncExternalStore } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { newId } from '../../utils/ids';
import { syncPackagesWithCalendar } from '../homework/services/calendar';
import { CalendarController, localIsoDate, sharedCalendarController, type CalendarState } from './state/controller';

export function useWeekCalendar(): { state: CalendarState; controller: CalendarController } {
  const db = useDatabase();
  const controller = sharedCalendarController(
    db,
    () =>
      new CalendarController(db, {
        clock: () => new Date().toISOString(),
        makeId: newId,
        today: () => localIsoDate(),
        afterPersist: () => syncPackagesWithCalendar(db),
      }),
  );
  useEffect(() => {
    void controller.init();
  }, [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return { state, controller };
}
