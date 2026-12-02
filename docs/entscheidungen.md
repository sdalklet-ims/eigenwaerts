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

### Phase 2, Stufe 2: interaktiver Kalender (Tab „Woche“)
- **Damit ist der offene Punkt „Drag-and-drop-Ansatz“ entschieden: eigene Pointer-Events** (`src/features/calendar/interaction/useGridGestures.ts`). Touch/Stift: Aufnehmen nach 250 ms Halten bei < 8 px Bewegung; bewegt sich der Finger vorher, ist es Wischen und die Fläche scrollt (`touch-action: pan-y`). Nach dem Aufnehmen verhindert ein nicht-passiver `touchmove`-Listener (`preventDefault`) das Scrollen, dazu Pointer Capture. Griffe haben `touch-action: none` und ziehen sofort. Maus: Ziehen ab 4 px. Kontextmenü/Callout bei langem Drücken auf Blöcken unterdrückt. Nach einer Geste wird der folgende Klick 600 ms verschluckt (sonst öffnete sich das Sheet).
- **Griffe nur am ausgewählten Block.** Ausgewählt wird durch langes Drücken ohne Bewegung, nach dem Ziehen oder durch Antippen (Sheet schließen → Griffe sichtbar). Grund: Bei 15-Min-Blöcken (20 px) würden dauerhafte Griffe mit 44-px-Trefferfläche den ganzen Block und die Nachbarn überdecken. Trefferfläche immer 44 px, bei Blöcken < 60 px vollständig außerhalb des Blocks, der sichtbare Griff sitzt knapp außerhalb der Kante – die Blockhöhe bleibt maßstabsgetreu. Tippen auf freie Fläche hebt eine Auswahl zuerst nur auf (öffnet erst beim nächsten Tippen „Neuer Eintrag“); Escape hebt sie ebenfalls auf.
- **Zustand außerhalb von React** (`state/controller.ts`, mit `useSyncExternalStore` angebunden): lädt alle Serien plus konkrete Einträge/Horte Mo–So der angezeigten Woche, expandiert Serien (`expandRecurring`), leitet die Hort-Zuordnung ab (`assignHortContainers`). Planungsfunktionen (`state/planner.ts`) sind rein und liefern einen **Planungsschritt** = Liste von Datensätzen vorher/nachher (`Change`). Gespeichert wird sofort in einer Transaktion über `calendarEvents`, `hortContainers`, `recurringEvents`; die Woche wird danach neu aus IndexedDB gelesen.
- **Rückgängig/Wiederholen** über `UndoStack<{ step }>`: Rückgängig schreibt die `before`-Stände, Wiederholen die `after`-Stände. Wirkt auch, wenn inzwischen eine andere Woche angezeigt wird. Der Verlauf lebt nur im Arbeitsspeicher (nach Neuladen leer, max. 50 Schritte). Jeder Tastendruck im Detail-Sheet ist ein eigener Schritt.
- **Datenbank einmal öffnen:** `src/hooks/DatabaseProvider.tsx` (geteiltes `openDatabase`-Promise, auch unter StrictMode nur eine Verbindung).
- **Tageszeiten:** aus `AppSettings.dayStart/dayEnd`, sonst Konstanten `DEFAULT_DAY_START = '07:00'`, `DEFAULT_DAY_END = '20:00'` (`state/persistence.ts`); ungültige oder nicht im 15-Min-Raster liegende Werte fallen auf den Standard zurück. Eine Oberfläche dafür folgt mit dem Profil (Phase 4); es wird kein Einstellungsdatensatz geschrieben.
- **Serien:** Bei Änderung oder Entfernen eines Vorkommens kommt die Frage „Nur diesen Termin … oder alle?“. „Nur diesen“ = `materializeOccurrence` (Serie bekommt nur eine Ausnahme). „Alle“ ändert die Serie selbst (Zeiten, Titel, Wochentag wird ersetzt) für **alle** Wochen, auch vergangene; geprüft (canPlace) werden nur die Vorkommen der angezeigten Woche. „Alle entfernen“ löscht die Serie; bereits herausgelöste Einzeltermine bleiben. Das Detail-Sheet merkt sich die Antwort, solange es offen ist. Neue Serien gelten ab dem gewählten Tag (`validFrom`), ohne Enddatum.
- **Hort:** Hort-Vorkommen einer Serie werden in der Ansicht als `HortContainer` geführt; „nur diesen“ speichert einen konkreten Hort mit `recurringEventId`. Verkürzen/Verschieben über `resizeOrMoveHort` plus `canPlace` (zweiter Hort am Tag abgelehnt), Verschieben auf einen anderen Tag meldet alle zugehörigen Aufgaben als verdrängt. Aufgaben werden nie mitbewegt; `hortContainerId` wird nach jedem Schritt aus der Enthaltung neu abgeleitet (gehört zum selben Rückgängig-Schritt). Verdrängte Aufgaben → Sheet mit `buildDisplacedPrompt` und Tag-/Zeitwahl, Knopf „Passt so“ lässt alles, wie es ist. Beim Entfernen eines Horts nur ein Hinweis (Anzahl), keine Rückfrage.
- **Hort-Beschriftung** (Auffälligkeit aus Stufe 1 behoben): senkrechter Streifen links im Hort (🧸 + „Hort 13:00–16:00“), Aufgaben im Hort sind um 32 px eingerückt (`INDENT_PX`) und verdecken die Beschriftung nie.
- **Blockdarstellung:** 30-/45-Min-Blöcke zweizeilig eng (`cal-block--compact`), 15-Min-Blöcke einzeilig; in Spalten < 150 px blendet eine Container-Query bei 15-Min-Blöcken die Uhrzeit aus (steht im `aria-label` und im Sheet). Status „offen“ wird im `aria-label` nur noch bei Aufgaben/Lernzeit genannt.
- **Anlegen-Arten:** Schule, Hort, Sport, Tanzen, Hobby, Spielen, Freizeit, Sonstiges, Lernzeit. „Hobby“ ist keine eigene `EventKind` (kein Typ-/Schemawechsel nötig): gespeichert als `sonstiges` mit Kollisionsklasse `exklusiv`, angezeigt mit 🎨. „Lernzeit“ = `lernen`/`aufgabe` ohne `packageRef` (bis Phase 3 die Pakete bringt). Vorgabe im Anlegen-Sheet: Lernzeit, 30 Min.
- **Rückfrage auf geplanter Freizeit:** „Hier ist schon etwas Schönes geplant. Soll die Aufgabe (bzw. der Eintrag) trotzdem hierhin?“ Ja/Nein, darunter, was dort steht. Ablehnungen: Block springt zurück, freundliche Meldung (Toast bzw. im Sheet), kein Ton.
- **Planungshinweis:** höchstens ein 💭-Knopf im Tageskopf (nur wenn `suggestPlanningHint` etwas liefert), öffnet eine kleine Frage mit „Ich schau mal“ / „Ausblenden“. Für andere Tage als heute wird „heute“ durch den Wochentag ersetzt. Ausblenden gilt bis zum Neuladen (bewusst nicht gespeichert).
- **Sheets/Dialoge** über natives `<dialog>` (`showModal`: Fokusfalle, Escape). Fokus landet auf der Überschrift, nicht im Namensfeld, damit auf dem iPad nicht sofort die Tastatur erscheint. Aktionsleiste unten klebt (Querformat 820 px Höhe).
- **App-Rahmen:** `.app` hat jetzt eine feste Höhe (100dvh minus Safe-Areas), damit der Kalender intern scrollt und die Navigation unten bleibt; die doppelte Safe-Area-Polsterung in `app.css` (body setzt sie bereits) wurde entfernt.
- **Browser-Tests** (`tests/e2e/*.mjs`, `npm run test:e2e`): baut, startet `vite preview` auf Port 4179 (änderbar per `E2E_PORT`), fährt Chromium über das global installierte `playwright` mit `hasTouch/isMobile`, Touch-Gesten per CDP `Input.dispatchTouchEvent`, feste Uhrzeit (Mi 2.12.2026) über `clock.setFixedTime`, Testdaten (Fantasie) direkt in IndexedDB. Viewports iPad quer 1180×820 und hochkant 820×1180. Screenshots bei Fehlern nach `test-results/` (ignoriert). **Nicht in der GitHub-Action**, weil dort keine Browser garantiert sind und Playwright keine Projektabhängigkeit ist; vor dem Mergen lokal ausführen.
- **Nur im Chromium-Emulator geprüft, nicht auf echtem iPad-Safari:** Long-Press vs. Scrollen, `preventDefault` auf `touchmove` nach dem Aufnehmen, Unterdrückung von Callout/Textauswahl, Griffe mit `touch-action: none`, `<dialog>`-Verhalten und Bildschirmtastatur, `writing-mode: vertical-rl` im Hort-Streifen, Container-Queries (Safari ≥ 16). WebKit stand nicht zur Verfügung.

## Phase 3: Aufgaben (Stufe 1, Logik)
- **Zeitschätzung:** `AssignmentPackage.estimatedAt` (optional, additiv, keine Migration). `null` = noch nicht eingeschätzt; Einplanen ohne Schätzung wird freundlich abgelehnt. Das Kind schätzt selbst, es gibt keine automatischen Vorschläge.
- **Schere:** Pakete sind zusammenhängend und enthalten jede Seite genau einmal (Tests über alle Schnittkombinationen). Angefangene/geschaffte Pakete werden nie zerlegt. Eingeplante Pakete: erst Rückfrage; der vordere Teil behält ID und Kalendereintrag, der hintere landet in „Noch einzuplanen“.
- **Doppeltes Einplanen:** Ein bereits eingeplantes Paket wird verschoben, nie dupliziert. Der Status steht nur am Paket (eine Quelle der Wahrheit).
- **Fortschritt:** Es werden nur Pakete gezählt (kein Prozent, keine Minuten/Seiten als Leistungsmaß). Freiwillige Pakete zählen getrennt und beeinflussen „Pflicht bearbeitet“ nicht.
- **Wochen-Update:** Abruf mit `cache: 'no-store'` plus Cache-Busting; nur neue/höhere Revisionen werden geladen; Offline-Fehler sind freundliche Meldungen. Revisionen überschreiben nie Pakete oder Planung; Konflikte entscheidet das Kind, fehlende Seiten werden markiert, nie gelöscht.

## Phase 3 (Stufe 2, UI)
- **Ein Controller für Woche und Aufgaben** (`sharedCalendarController`, einer pro Datenbank und Seite). Damit teilen beide Tabs denselben Rückgängig-Verlauf; er bleibt beim Tab-Wechsel erhalten (vorher ging er beim Wechsel verloren). Nach jedem Neuladen weiterhin leer.
- **Paket-Schritte im Kalender-Verlauf über Vorher/Nachher-Schnappschuss** (`controller.record`): Vor einem Dienstaufruf (`schedulePackage`, `movePackageEvent`, `unschedulePackage`, `setPackageMinutes`, `cutPackage`, `mergePackages`) werden alle Pakete und Kalendereinträge gelesen, danach erneut; der Unterschied wird ein normaler `PlanStep` (neue `Change`-Art `assignmentPackages`). Die Dienste bleiben unverändert und werden nur umhüllt. Abgelehnte Schritte landen nicht im Verlauf.
- **Pakete werden beim Rückgängig/Wiederholen feldweise geschrieben** (`resolvePackageWrite`): nur Felder, die der Schritt selbst geändert hat, werden zurückgesetzt. So geht z. B. ein später gesetzter Status nicht verloren. Würde ein Schritt ein Paket entfernen, an dem inzwischen weitergearbeitet wurde (Status oder Einplanung anders), wird **nichts** geschrieben, der Verlauf wird geleert und das Kind bekommt einen freundlichen Hinweis.
- **Status ist kein Planungsschritt** (wird sofort gespeichert, nicht im Verlauf): Abhaken ist eine Rückmeldung, keine Planung, und lässt sich jederzeit im Sheet zurücksetzen. Ebenso ohne Verlauf: Import, Update-Prüfung, eigene Aufgabe, Konfliktentscheidungen.
- **Abgleich nach jeder Änderung:** `afterPersist` des Controllers ruft `syncPackagesWithCalendar` nach Speichern, Rückgängig, Wiederholen und jedem Paket-Schritt (vor dem Neuladen). Eine `revision` im Controller-Zustand lässt Aufgaben-Tab und Leiste neu laden.
- **Paket-Blöcke:** Titel/Farbe/Status kommen live vom Paket (`toGridBlocks(view, packageInfo)`), Status als SVG-Symbol + Text (○ offen, ◐ angefangen, ✓ geschafft; ✓ als `AnimatedCheck`, gezeichnet nur direkt nach dem Abhaken, sonst statisch). **Keine Größen-Griffe**: Die Dauer ist die Schätzung und wird im Paket-Sheet geändert (`setPackageMinutes`, Ende passt sich an oder freundliche Ablehnung). Verschieben per Ziehen bleibt (`movePackageEvent`, Vorprüfung mit `planPackageEventChange`). Antippen öffnet das Paket-Sheet statt des Eintrag-Sheets; „Entfernen“ gibt es dort nicht, nur „Zurück zu Noch einzuplanen“ (Paket wird nie gelöscht).
- **Leiste „Noch einzuplanen“** (nur sichtbar, wenn die angezeigte Woche Pakete hat): Querformat rechts (280 px, eingeklappt 64-px-Streifen), Hochformat unten (eingeklappt eine Zeile, ausgeklappt waagerecht wischbar). Offen/zu wird per `localStorage` (mit try/catch) gemerkt. Gezeigt werden nicht geschaffte, nicht eingeplante Pakete der angezeigten Woche (Pakete anderer Wochen erscheinen in deren Woche).
- **Ziehen aus der Leiste** ist eine externe Quelle in `useGridGestures` (`data-package-drag`): Touch nach 250 ms Halten, Maus ab 4 px. Vorschau und Prüfung wie beim Verschieben (`planPackagePlacement` = Vorprüfung von `schedulePackage`); über der Leiste/außerhalb des Rasters keine Vorschau, Loslassen dort bricht ab. Ohne Schätzung startet kein Ziehen, stattdessen der Hinweis „Schätz zuerst …“. Rand-Scrollen beginnt bei Paketen aus der Leiste erst nach 350 ms über dem Raster, sonst scrollte schon das Hineinziehen von unten (Hochformat). Rückfrage bei geplanter Freizeit wie im Kalender.
- **Hort-Verkürzen** nutzt die bestehende Verdrängungs-Logik; betrifft sie einen Paket-Block, öffnet sich das Paket-Sheet mit derselben Frage und „Passt so“.
- **Aufgaben-Tab:** eigene Wochenwahl (Start = Woche des Kalenders), Fortschritt nur als Zahlen aus `logic/progress` (Woche: Pflichtaufgaben + freiwillige Pakete getrennt; je Fach Pflicht- und freiwillige Pakete). Konflikte: nur Aufgaben-Konflikte (Klassenarbeiten folgen in Phase 5); der Text wird ohne Wochen-ID/Revision angezeigt. Rückgängig/Wiederholen auch hier (gemeinsamer Verlauf), damit ein Schnitt mit einem Tipp zurückgenommen werden kann.
- **Aufteilen** nur bei Aufgaben mit mindestens zwei Seiten (vorher erschien der Knopf auch ohne Seiten und zeigte nur einen Satz). Die Seitenreihe zeigt jetzt, was zusammengehört: ein Band in Fachfarbe verbindet die Seiten eines Pakets, geschnitten = Lücke mit gestrichelter Schnittlinie; Seitenlücken im Plan (z. B. 2 → 5) bekommen ein „…“ und ein gestricheltes Band. Die Schnitt-Bewegung war kaum sichtbar (die Breitenanimation wurde von der Beschriftung überdeckt): jetzt öffnet sich die Lücke, die Schnittlinie zeichnet sich, die Schere schnappt (360 ms, bei `prefers-reduced-motion` aus).
- **Status-Symbole** ○/◐ waren in Nunito zu klein/dünn → `StatusMark` (SVG, 18–24 px) in Paket-Chips, Kalenderblöcken, Sheet und Fortschrittszeilen.
- **Update-Prüfung beim Start:** einmal pro Seitenaufruf, 300 ms verzögert, still (keine Meldung, auch offline nicht). Der Knopf „Nach neuem Wochenplan schauen“ zeigt das Ergebnis als Satz (neu/aktualisiert/aktuell/offline) aus dem Dienst.
- **Eigene Aufgabe:** gilt für die angezeigte Woche; Seiten werden schon beim Tippen geprüft (`parsePageInput`), Fehler stehen am Feld.
- **Browser-Tests** `tests/e2e/homework.e2e.mjs` (20 Fälle in beiden Ausrichtungen), Wochenpläne per `context.route('**/data/**')` (Fantasie-Fixtures). Ohne Angabe ist `data/` in den Tests „offline“, damit die Kalendertests nicht von `public/data` abhängen. `E2E_ONLY=calendar|homework`, Screenshots mit `E2E_SHOTS=<Ordner>`.
- **Nur im Chromium-Emulator geprüft (nicht auf echtem iPad-Safari):** Long-Press-Ziehen aus der Leiste (auch waagerecht wischbare Leiste im Hochformat: `touch-action: pan-x` gegen Long-Press), Rand-Scrollen beim Hineinziehen, gestapelte `<dialog>` (Rückfrage über dem Paket-Sheet), Dateiauswahl über verstecktes `<input type="file">` (auf dem iPad öffnet sich die Dateien-App), `<input type="date">` (im Emulator englisches Format), Optik von SVG-Symbolen und Animationen. Echte Netzabbrüche wurden nur simuliert (`route.abort`), nicht der Service Worker im Offline-Betrieb.
- **Bekannte Grenzen:** Der Verlauf liest für jeden Paket-Schritt alle Pakete und Einträge (bei sehr vielen Wochen spürbar, bisher klein). Die Leiste zeigt nur die angezeigte Woche. Ein Klick innerhalb von 600 ms nach einer Geste wird (wie bisher im Kalender) bewusst verschluckt.

## Phase 4: Onboarding und Profil (Stufe 1, Logik)
- **Smileys:** 😕=1, 😐=3, 😊=5 (gespeicherte 2 → 😕, 4 → 😊). Neue Dimensionen `hausaufgaben-gern`, `alleine-arbeiten`, `einteilen` additiv; alte bleiben gültig. „Hilfe holen“ wird nie negativ formuliert.
- **Antworten steuern nichts:** keine Klassifizierung, keine Anpassung von Plan oder Schwierigkeit (Test prüft das). Sie werden nur mit Datum als Lernprofil-Snapshot gespeichert (`lernprofil:onboarding`).
- **Entwurf** liegt in `AppSettings.onboardingDraft` (keine Migration, DB-Version bleibt 1); Abbruch und Neuladen verlieren nichts. Abschluss ist idempotent; Überspringen ist überall möglich, auch ohne Namen.
- **Fächer:** Zuordnung über alle Schreibweisen (`importNames`), z. B. „Mathe“ ↔ „Mathematik“, ohne Doppel-Fächer. Ein vorhandenes Fach behält seinen Namen. Fächer mit Aufgaben werden nicht gelöscht, nur archiviert.
- **Profilbild:** optional (`UserProfile.avatarImage`, nur lokal, jpeg/png/webp, ≤150 000 Zeichen, Verkleinerung in der UI). Die lokale Sicherung nimmt NUR dieses Feld mit; alle anderen Bilder werden beim Export und Import entfernt. Die Sicherung ist eine lokale Datei der Familie und gelangt nie ins Repo.
- **Einstellungen:** Tageszeiten im 15-Min-Raster, Start < Ende, mind. 4 h; Paketlänge 15–120 Min; Lieblingsfarbe nur aus den Pastell-Tokens.
- **Avatare:** acht handgezeichnete SVG-Avatare als React-Komponenten (keine Bilddateien); `AVATARS[].file` in der Profil-Logik wird nicht verwendet.

## Offen / noch zu entscheiden
- Drag-and-drop-Ansatz im Kalender (Phase 2): Bibliothek (z. B. dnd-kit) oder eigene
  Pointer-Events. Kriterium: zuverlässiges Touch-Verhalten auf iPad-Safari ohne
  Scroll-Konflikte. Wird in Phase 2 per Prototyp entschieden und hier dokumentiert.
