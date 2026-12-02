// React-Anbindung des Kalender-Controllers. Woche und Aufgaben teilen sich einen
// Controller (und damit den Rueckgaengig-Verlauf), solange die Seite offen ist.

import { useEffect, useSyncExternalStore } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { newId } from '../../utils/ids';
import { CalendarController, localIsoDate, sharedCalendarController, type CalendarState } from './state/controller';
import { syncAllPackagesWithCalendar } from './state/sync';

export function useWeekCalendar(): { state: CalendarState; controller: CalendarController } {
  const db = useDatabase();
  const controller = sharedCalendarController(
    db,
    () =>
      new CalendarController(db, {
        clock: () => new Date().toISOString(),
        makeId: newId,
        today: () => localIsoDate(),
        afterPersist: () => syncAllPackagesWithCalendar(db),
      }),
  );
  useEffect(() => {
    void controller.init();
  }, [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return { state, controller };
}
