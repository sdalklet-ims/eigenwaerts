// Texthelfer: Begruessung und Hinweise zur Datensicherung. Kurz, freundlich, ohne Druck.

import { nameOrNull } from './profile';

export type GreetingContext = 'woche' | 'heute' | 'aufgaben' | 'arbeiten' | 'ich' | 'willkommen' | 'zurueck';

const GREETING_LINES: Readonly<Record<GreetingContext, string>> = {
  woche: 'Das ist deine Woche.',
  heute: 'Das ist dein Tag heute.',
  aufgaben: 'Das sind deine Aufgaben.',
  arbeiten: 'Schön, dass du loslegst.',
  ich: 'Das ist deine Seite.',
  willkommen: 'Schön, dass du da bist.',
  zurueck: 'Schön, dass du wieder da bist.',
};

/** „Hallo, Mia! Das ist deine Woche.“ – ohne Namen „Hallo! Das ist deine Woche.“ */
export function greeting(firstName: string | null | undefined, kontext: GreetingContext = 'willkommen'): string {
  const name = nameOrNull(firstName);
  const line = GREETING_LINES[kontext] ?? GREETING_LINES.willkommen;
  return name ? `Hallo, ${name}! ${line}` : `Hallo! ${line}`;
}

/** Hinweise zur lokalen Speicherung und Datensicherung (fuer „Ich“ und das Onboarding-Ende). */
export const BACKUP_TEXTS = {
  title: 'Deine Daten bleiben hier',
  localOnly: 'Alles, was du einträgst, bleibt nur auf diesem Gerät. Nichts wird ins Internet geschickt.',
  mayBeLost:
    'Manchmal löscht das Gerät solche Daten, zum Beispiel durch Systemeinstellungen oder wenn jemand die Website-Daten im Browser löscht.',
  recommendation: 'Darum ist eine Sicherung eine gute Idee. Mach sie ab und zu, zum Beispiel einmal in der Woche.',
  howTo: 'Die Sicherung ist eine Datei. Heb sie gut auf, zum Beispiel in den Dateien auf dem iPad.',
  exportButton: 'Sicherung speichern',
  importButton: 'Sicherung zurückholen',
  importWarning: 'Beim Zurückholen wird der Stand aus der Datei übernommen. Was jetzt hier steht, wird dabei ersetzt.',
  exportDone: 'Die Sicherung ist gespeichert.',
  importDone: 'Deine Daten sind wieder da.',
  profileImageNote: 'Dein Profilbild kommt mit in die Sicherung. Andere Bilder nicht.',
} as const;

/** Kurzfassung in einem Absatz (z.B. am Ende des Onboardings). */
export const BACKUP_HINT_SHORT = `${BACKUP_TEXTS.localOnly} ${BACKUP_TEXTS.mayBeLost} ${BACKUP_TEXTS.recommendation}`;

/** Hinweis vor dem Loeschen aller Daten (ruhig, ohne Angst zu machen). */
export const DELETE_TEXTS = {
  title: 'Alles löschen?',
  body: 'Dann ist alles weg, was hier gespeichert ist: Profil, Plan, Pakete und Notizen. Mit einer Sicherung kannst du es später zurückholen.',
  confirm: 'Ja, alles löschen',
  cancel: 'Lieber nicht',
} as const;
