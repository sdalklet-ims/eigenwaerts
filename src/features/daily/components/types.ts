// View-Modelle für die Tagesansicht „Heute“, offene Aufgaben und die tägliche Selbstreflexion.
// Rein darstellend, per Props gesteuert. Keine Persistenz, keine Beispieldaten im Produktcode.

/** Status einer Aufgabe bzw. eines Pakets (wie im Aufgabenbereich). */
export type DayItemStatus = 'offen' | 'angefangen' | 'geschafft';

export type DayItemKind =
  | 'schule'
  | 'hort'
  | 'fest'
  | 'aufgabe'
  | 'lernen'
  | 'persoenlich'
  | 'freizeit'
  | 'pruefung';

/** Ein Eintrag des Tages (Unterricht, Hort, fester Termin, Aufgabe, Lernpaket, Freizeit, Prüfungstag). */
export type DayItemView = {
  id: string;
  kind: DayItemKind;
  title: string;
  /** Zeitspanne als Text, z. B. "14:00–14:30". null = ohne Uhrzeit (nie eine erfundene Uhrzeit). */
  timeLabel: string | null;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-sky". */
  subjectColorVar?: string;
  /** Fachname als Text, z. B. "Mathe". */
  subject?: string;
  /** Symbol (Emoji), rein dekorativ. Fehlt es, wird ein Standardsymbol je Art gezeigt. */
  symbol?: string;
  status?: DayItemStatus;
  /** true = Pflicht, false = freiwillig. */
  required?: boolean;
  /** Geschätzte Dauer in Minuten. null = „Zeit schätzen“. Fehlt der Wert, wird keine Dauer gezeigt. */
  plannedMinutes?: number | null;
  /** Aufgaben im Hort (eingerückt verschachtelt). */
  nested?: DayItemView[];
  /** Ort als Text, z. B. "Turnhalle". */
  locationLabel?: string | null;
};

/** Eine offene Aufgabe, die noch keinen Zeitpunkt hat oder nicht erledigt wurde. */
export type OpenItemView = {
  id: string;
  title: string;
  subject: string;
  /** CSS-Variablenname aus tokens.css, z. B. "--color-butter". */
  subjectColorVar: string;
  required: boolean;
  /** Sachlicher Text zum alten Zeitpunkt, z. B. "war am Di 14:00". null = keiner. */
  whenLabel: string | null;
  /** Sachlicher Abgabehinweis, z. B. "Abgabe war am Fr 4. Dez". Ohne Warnfarbe. */
  deadlineNote: string | null;
  /** Seitenangabe, z. B. "S. 24–25". */
  pagesLabel?: string;
  /** false blendet „Zurück zu Noch einzuplanen“ aus (z. B. wenn es gar nicht eingeplant ist). Standard true. */
  canReturnToUnplanned?: boolean;
};

/** Beschriftungen der drei Wege für eine offene Aufgabe (Texte kommen von außen). */
export type OpenItemLabels = {
  newTime: string;
  otherDay: string;
  back: string;
};

/** Eine Zeile der Tagesübersicht, z. B. „3 von 5 Mathepaketen geschafft“. */
export type DayProgressLine = {
  id: string;
  text: string;
  /** Status als Symbol; fehlt er, wird kein Symbol gezeigt. */
  status?: DayItemStatus;
};

/** Ein Eintrag der Reflexions-Zusammenfassung, z. B. „Wie war es? 😊 Gut“. */
export type ReflectionSummaryItem = {
  id: string;
  label: string;
  /** Antwort als Text. */
  valueLabel: string;
  /** Emoji oder Symbol, rein dekorativ. */
  symbol?: string;
};

/** Wert der Frage „Wie lange hast du gearbeitet?“: Minuten, „weiß ich nicht“ oder noch nicht beantwortet. */
export type WorkMinutesValue = number | 'unknown' | null;
