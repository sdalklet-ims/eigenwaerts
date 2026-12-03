// View-Modelle für das Wochenbuch (Phase 7): Wochenrückblick, Wochenkarte, Wochendetails,
// Entdeckungen und Früher/Heute-Vergleich. Rein darstellend, per Props gesteuert.
// Keine Persistenz, keine Beispieldaten im Produktcode.

/** Status einer Aufgabe in der Woche (wie im Tagesbereich). */
export type WeekItemStatus = 'offen' | 'angefangen' | 'geschafft';

/** Art eines Blocks im Wochenkalender (Miniatur). */
export type WeekBlockKind =
  | 'schule'
  | 'hort'
  | 'fest'
  | 'aufgabe'
  | 'lernen'
  | 'persoenlich'
  | 'freizeit'
  | 'pruefung';

/** Eine Fachzeile im Wochenrückblick, z. B. „Mathe · 3 von 4“. */
export interface WeekSubjectCountView {
  id: string;
  subject: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". Fehlt er, gilt Himmelblau. */
  subjectColorVar?: string;
  /** Erledigte Aufgaben. */
  done: number;
  /** Alle Aufgaben des Fachs. Fehlt der Wert, wird nur die erledigte Zahl gezeigt. */
  total?: number;
}

/** Erledigte Aufgaben je Wochentag. label z. B. "Mo". */
export interface WeekDayCountView {
  label: string;
  count: number;
}

/** Ein Lernort mit Anzahl, z. B. „Küche · 2 Mal“. */
export interface WeekPlaceCountView {
  id: string;
  label: string;
  count: number;
}

/** Zahlen des Wochenrückblicks. Leere Teile (0, fehlende Listen) werden nicht gezeigt. */
export interface WeekSummaryView {
  requiredDone: number;
  requiredTotal: number;
  optionalDone: number;
  subjects?: WeekSubjectCountView[];
  /** Mo–So, erledigte Aufgaben. */
  dayCounts?: WeekDayCountView[];
  /** Geplante Arbeitszeit in Minuten. null/fehlend = nicht vorhanden. */
  plannedMinutes?: number | null;
  /** Tatsächliche (angegebene) Arbeitszeit in Minuten. null/fehlend = nicht vorhanden. */
  actualMinutes?: number | null;
  /** Lernorte aus dem Plan. */
  placesPlanned?: WeekPlaceCountView[];
  /** Lernorte, die das Kind angegeben hat. */
  placesActual?: WeekPlaceCountView[];
}

/** Ein Block der Wochenminiatur. Zeiten in Minuten seit 00:00. */
export interface MiniCalendarBlock {
  id: string;
  /** Spaltenindex in dayLabels (0 = erste Spalte). */
  column: number;
  startMinute: number;
  endMinute: number;
  kind: WeekBlockKind;
  /** CSS-Variablenname aus tokens.css für Fächer (aufgabe/lernen). Sonst gilt die Art. */
  colorVar?: string;
  /** Erledigtes Paket: zeigt ein Haken-Symbol. */
  done?: boolean;
}

/** Miniatur einer Woche: 5–7 Spalten, Zeitraum von fromMinute bis toMinute. */
export interface MiniCalendarView {
  /** Spaltenbeschriftungen, z. B. ["Mo","Di","Mi","Do","Fr"]. */
  dayLabels: string[];
  fromMinute: number;
  toMinute: number;
  blocks: MiniCalendarBlock[];
}

/** Eine Wochenkarte in der Liste der Wochenbuch-Seiten. */
export interface WeekCardView {
  id: string;
  /** Titel, z. B. „KW 49 · 30. Nov – 6. Dez“. */
  title: string;
  /** 1–2 Zeilen mit Zahlen, z. B. „3 von 4 Pflichtaufgaben geschafft“. Mehr als zwei werden nicht gezeigt. */
  lines: string[];
  /** true = es gibt einen Wochenrückblick. */
  hasReflection: boolean;
  /** Kurzer Zusatz im Kopf, z. B. „Läuft gerade“. */
  note?: string;
  calendar: MiniCalendarView;
}

/** Eine Aufgabe im Wochendetail. */
export interface WeekTaskView {
  id: string;
  title: string;
  subject?: string;
  subjectColorVar?: string;
  status: WeekItemStatus;
  /** true = Pflicht, false = freiwillig. Fehlt der Wert, wird nichts gezeigt. */
  required?: boolean;
  /** Abgabe- oder Termintext, z. B. „Abgabe Fr 4. Dez“. */
  dateLabel?: string;
  /** Zusätzliche sachliche Hinweise, z. B. „Steht nicht mehr im Wochenplan“. */
  notes?: string[];
  /** Pakete der Aufgabe (eingerückt), jeweils mit Status. */
  packages?: WeekTaskPackageView[];
}

/** Ein Paket einer Aufgabe im Wochendetail. */
export interface WeekTaskPackageView {
  id: string;
  title: string;
  status: WeekItemStatus;
  /** z. B. „Mi, 2. Dez · 14:00–14:30“ oder „Nicht eingeplant“. */
  detail?: string;
}

/** Eine Frage mit Antwort aus dem Wochenrückblick. answer null = nicht beantwortet. */
export interface ReflectionAnswerView {
  id: string;
  question: string;
  answer: string | null;
}

/** Status einer Entdeckung: vorgeschlagen von eigenwärts, bestätigt oder vom Kind geändert. */
export type InsightStatus = 'vorgeschlagen' | 'bestaetigt' | 'geaendert';

/** Eine Entdeckung („Meine Entdeckungen“). Nur vorsichtig, nur aus echten Angaben. */
export interface InsightView {
  id: string;
  text: string;
  status: InsightStatus;
}

/** Dreistufige Selbsteinschätzung mit Smiley. */
export type SmileyValue = 'eher-nicht' | 'geht-so' | 'ja';

/** Eine Bewertung im Früher/Heute-Vergleich: Smiley oder freier Text (z. B. für die Aufgabenerledigung). */
export type ProgressRating = { smiley: SmileyValue } | { text: string };

/** Eine Dimension im Früher/Heute-Vergleich. null = nicht beantwortet. */
export interface ProgressDimensionView {
  id: string;
  label: string;
  start: ProgressRating | null;
  now: ProgressRating | null;
  /** Eigener neutraler Hinweis; fehlt er, gilt der Standardtext. */
  note?: string;
}

/** Eine Option einer Mehrfachauswahl. */
export interface MultiChoiceOption {
  id: string;
  label: string;
  /** Emoji oder Symbol, rein dekorativ. */
  symbol?: string;
}

/**
 * Antwort einer Mehrfachauswahl.
 * other: null = „Etwas anderes“ nicht gewählt, sonst der eingetippte Text (auch leer).
 * unknown: „Das weiß ich noch nicht“. Ist es gewählt, sind die anderen Angaben leer.
 */
export interface MultiChoiceValue {
  selectedIds: string[];
  other: string | null;
  unknown: boolean;
}
