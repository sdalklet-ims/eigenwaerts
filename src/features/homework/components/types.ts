// View-Modelle für den Aufgabenbereich. Rein darstellend, per Props gesteuert, keine Persistenz.

export type PackageStatus = 'offen' | 'angefangen' | 'geschafft';

/** Ein Paket: ein Stück einer Aufgabe, das eingeplant und bearbeitet wird. */
export type PackageView = {
  id: string;
  /** Anzeige, z. B. "S. 24–25". */
  label: string;
  pages: number[];
  /** Geschätzte Dauer in Minuten. null = noch nicht geschätzt. */
  plannedMinutes: number | null;
  status: PackageStatus;
  /** Eingeplanter Zeitpunkt als Text, z. B. "Di 15:00". */
  scheduledLabel?: string | null;
};

/** Eine Aufgabe mit ihren Paketen. */
export type TaskView = {
  id: string;
  subject: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". */
  subjectColorVar: string;
  subjectSymbol?: string;
  material: string | null;
  description: string;
  pages: number[];
  required: boolean;
  /** Abgabe ohne Präfix, z. B. "Fr 4. Dez". Der Text „Abgabe:“ wird ergänzt. */
  dueLabel?: string | null;
  packages: PackageView[];
};
