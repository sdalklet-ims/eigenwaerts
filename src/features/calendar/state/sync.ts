// Abgleich nach jeder gespeicherten Kalender-Aenderung (afterPersist des Controllers):
// Hausaufgabenpakete und Lernpakete der Klassenarbeiten mit ihren Kalendereintraegen.
// Beide Abgleiche loeschen nie etwas; sie setzen nur calendarEventId passend.

import type { EigenwaertsDatabase } from '../../../storage';
import { syncExamPackagesWithCalendar } from '../../exams/services/calendar';
import { syncPackagesWithCalendar } from '../../homework/services/calendar';

export async function syncAllPackagesWithCalendar(db: EigenwaertsDatabase): Promise<void> {
  await syncPackagesWithCalendar(db);
  await syncExamPackagesWithCalendar(db);
}
