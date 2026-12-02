# Entscheidungen (Architecture Decision Log)

Format: Datum · Entscheidung · Begründung · Alternativen.

## 2026-12-02 · Phase 1

**Stack: React 19 + TypeScript (strict) + Vite + vite-plugin-pwa + idb + ajv + Vitest.**
Vorgabe aus dem Produktkonzept; alle Bibliotheken sind weit verbreitet und gepflegt.
`idb` ist nur ein dünner Promise-Wrapper um IndexedDB (kein Lock-in, kleine Größe).
`ajv` validiert das verbindliche JSON-Schema der Wochenpläne.

**Hosting-Unterpfad `/eigenwaerts/`.** GitHub Pages liefert Projektseiten unter
`/<repo>/` aus. Vite `base`, Manifest (`scope`, `start_url`), Service Worker und
Datenabrufe nutzen diesen Pfad zentral über `import.meta.env.BASE_URL`.

**Service Worker: Precache der App-Shell, aber `data/` ist ausgenommen (NetworkFirst).**
Sonst würde ein alter Cache neue Wochenpläne verdecken (Anforderung §4). Offline
bleiben bereits geladene Pläne trotzdem verfügbar, weil sie zusätzlich lokal in
IndexedDB als Snapshot gespeichert werden (vergangene Wochen unabhängig von Online-Dateien).

**Update-Strategie `registerType: 'prompt'`.** Ein stilles Neuladen mitten in einer
Planung wäre für ein Kind verwirrend; das Update wird angeboten und bewusst übernommen.

**Schriftart Nunito lokal über `@fontsource/nunito` (OFL).** Google Fonts ist im
Entwicklungsumfeld nicht erreichbar und ein CDN wäre ein externer Dienst (Datenschutz).
Die woff2-Dateien liegen in `public/fonts/`.

**Persönliche Daten nur in IndexedDB; Wochenplan-Snapshots lokal.** Das Repo enthält
ausschließlich anonymisierte Fantasie-Beispieldaten. `.gitignore` schließt Fotos aus.

**Wochenplan-Import ist konfliktorientiert.** Eine höhere `revision` überschreibt
nie bereits eingeplante/erledigte Pakete; stattdessen entsteht eine Konfliktliste,
über die das Kind entscheidet.

**Logo:** Vorlage `docs/logo-source.webp`, daraus werden PWA-/Apple-Touch-Icons erzeugt
(`maskable` mit Safe-Zone).

## Phase 1: Schema- und Speicherentscheidungen
- Wochenplan-Schema ist streng (draft-07, `additionalProperties: false`). ID-Muster: Aufgaben `JJJJ-KWnn-FACH-NN`, Klassenarbeiten `EX-JJJJ-MM-TT-FACH`, Index-Pfad `weeks/<weekId>.json`. Beim wöchentlichen Pflegen daran halten, sonst schlägt die Validierung fehl.
- Lokale ID importierter Aufgaben: `<weekId>:<taskId>` (deterministisch, Doppelimport trifft dieselbe Aufgabe). Jede importierte Revision wird als Snapshot gespeichert.
- Höhere Revision überschreibt nichts still: Änderungen werden als Konflikte in `importConflicts` gespeichert und vom Kind entschieden.
- Migrationen laufen in einer Upgrade-Transaktion; bei Fehler bleibt die alte Version erhalten.
- Backup entfernt Binärdaten/`data:image`; Import ersetzt alles in einer Transaktion.
- Bekannt: ajv kompiliert zur Laufzeit (`new Function`); bei späterer CSP wäre eine vorkompilierte Variante nötig.

## Phase 2: Kalender
- **Drag-and-drop mit eigenen Pointer-Events** (keine Bibliothek): 15-Min-Fang, Größenänderung, Hort-Verschachtelung und Rückfragen sind ohnehin eigene Logik. Scroll-Konflikte auf iPad: langes Drücken (~250 ms) startet das Verschieben, Größenänderungs-Griffe ziehen sofort, normales Wischen scrollt. Zusätzlich Bedienung per Antippen (Tag und Uhrzeit wählen).
- **Kalenderlogik rein und getrennt von der UI** (`src/features/calendar/logic`), Uhr und ID-Erzeugung als Parameter (deterministisch testbar).
- **Kollisionsmatrix (symmetrisch):** exklusiv↔exklusiv/aufgabe abgelehnt; aufgabe↔aufgabe abgelehnt; aufgabe/exklusiv ↔ rahmen (Hort) erlaubt; Aufgabe/exklusiv auf geplanter Freizeit nur nach Rückfrage; Rahmen↔Rahmen abgelehnt.
- **Hort verkürzen:** nichts wird verschoben oder gelöscht; betroffene Aufgaben werden gemeldet, das Kind wählt eine neue Zeit.
- **Auslastung:** Vereinigung von Zeiträumen (keine Doppelzählung der Hortzeit); Hinweise nur über einfache Schwellen (120 Min Aufgaben, 5 Aufgaben, weniger als 60 freie Minuten), höchstens ein Hinweis, nie automatisches Umplanen.

## Offen / noch zu entscheiden
- Drag-and-drop-Ansatz im Kalender (Phase 2): Bibliothek (z. B. dnd-kit) oder eigene
  Pointer-Events. Kriterium: zuverlässiges Touch-Verhalten auf iPad-Safari ohne
  Scroll-Konflikte. Wird in Phase 2 per Prototyp entschieden und hier dokumentiert.
