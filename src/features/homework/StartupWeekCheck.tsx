// Beim App-Start einmal still im Hintergrund nach neuen Wochenplaenen schauen.
// Nicht blockierend, ohne Meldung (auch offline nicht); neue Wochen erscheinen einfach
// im Tab „Aufgaben“ und in der Leiste „Noch einzuplanen“.

import { useEffect } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { useWeekCalendar } from '../calendar/useWeekCalendar';
import { homeworkActions } from './state/actions';

let started = false;

export function StartupWeekCheck() {
  const db = useDatabase();
  const { controller } = useWeekCalendar();
  useEffect(() => {
    if (started) return;
    started = true;
    // Kurz warten, damit die erste Ansicht zuerst fertig ist.
    const timer = window.setTimeout(() => {
      homeworkActions(db, controller)
        .checkWeeks()
        .catch(() => undefined);
    }, 300);
    return () => {
      // StrictMode: der zweite Effekt-Durchlauf startet nicht neu, der Timer darf laufen.
      void timer;
    };
  }, [db, controller]);
  return null;
}
