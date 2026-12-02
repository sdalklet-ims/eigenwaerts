// Darstellungstypen für den Wochenkalender. Rein per Props gesteuert, keine Persistenz.

export type GridBlockKind =
  | 'schule'
  | 'sport'
  | 'tanzen'
  | 'hort'
  | 'aufgabe'
  | 'lernen'
  | 'spielen'
  | 'freizeit'
  | 'sonstiges';

export type GridBlockStatus = 'offen' | 'angefangen' | 'geschafft';

/** Ein Block im Raster. startMin/endMin sind Minuten ab 00:00 des Tages. */
export type GridBlock = {
  id: string;
  dayIndex: 0 | 1 | 2 | 3 | 4;
  startMin: number;
  endMin: number;
  title: string;
  kind: GridBlockKind;
  /** Nur für aufgabe/lernen: CSS-Variablenname aus tokens.css, z. B. "--color-sage". */
  colorVar?: string;
  done?: boolean;
  status?: GridBlockStatus;
  /** Abweichendes Symbol (z. B. 🎨 für Hobby); sonst das Symbol der Art. */
  symbol?: string;
  /** Verweis auf einen Block desselben Tages (z. B. Aufgabe im Hort). */
  parentId?: string | null;
  /** Paket-Eintrag (Phase 3): ID des Pakets. Status kommt vom Paket. */
  packageId?: string;
  /** false: keine Griffe zur Größenänderung (Paket-Dauer = Schätzung, im Sheet änderbar). */
  resizable?: boolean;
  /** Häkchen zeichnen (nur direkt nach dem Abhaken), sonst statisch. */
  animateDone?: boolean;
};

export type GridDayIndex = GridBlock['dayIndex'];
