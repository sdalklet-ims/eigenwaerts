# CLAUDE.md – eigenwärts. („Meine Zeit. Mein Plan.“)

Dauerhafte Projektanweisung. Vor jeder Arbeit lesen. Änderungen an den
**verbindlichen pädagogischen Prinzipien** nur nach Rücksprache mit dem Nutzer.

## 1. Zweck
Kindgerechte iPad-Web-App (PWA) zur Förderung von Selbstorganisation und
selbstreguliertem Lernen bei Grundschulkindern (zunächst 3. Klasse). Keine
Fachinhalte. Das Produkt ist die Denkweise, nicht der Kalender.
Zyklus: **Planen → Handeln → Reflektieren → Verstehen → Anpassen.**
Die App nimmt dem Kind die Organisation nicht ab, sie bringt ihm das Organisieren bei.
Sie soll nicht zum Unterordnen erziehen, sondern zur Selbstorganisation.

## 2. Pädagogische Grundprinzipien (verbindlich)
Autonomie statt Fremdsteuerung · Struktur statt Druck · Kompetenzerleben statt
Leistungsbewertung · Selbstreflexion statt Fremdbewertung · sichtbarer Fortschritt
statt künstlicher Belohnung · Flexibilität statt starrer Pflichterfüllung ·
eigene Entscheidungen statt automatischer Organisation.

**Verboten:** Punkte, virtuelle Währungen, materielle Belohnungen, Belohnungswelten,
Ranglisten, Streaks, Abzeichen, Bestrafungen, Schulnoten, Leistungsdruck,
manipulative Gamification, elterliche Überwachung, separater Elternbereich,
psychologische Diagnosen/Persönlichkeitsbewertungen, automatische Umplanung,
automatische Aufteilungsvorschläge (V1), KI-APIs.
**Erlaubt:** sachliche Fortschrittsanzeigen (konkrete Zahlen), grüne Haken, kurze
positive Animationen.

Sprachstil: kurz, freundlich, Vorname, nie wertend („Du hast noch zwei Aufgaben
offen.“). Nie: versagt, mehr anstrengen, nicht fleißig genug, verlorene Serie,
übertriebenes Lob, Druck, Schuldgefühle. Hilfe holen ist nie negativ.
Erkenntnisse („Meine Entdeckungen“) nur vorsichtig, nur aus echten Angaben,
regelbasiert; das Kind kann bestätigen/ändern/ablehnen/löschen. Keine Daten → keine Aussage.

## 3. Verbindliche Designregeln
Name „eigenwärts.“ (mit Punkt, kleingeschrieben). Japanischer Papierstil, wie ein
liebevolles Notizbuch, keine Dashboard-/Schulsoftware-Optik.
Farben: Papier `#F8F6F0`, Tusche `#343D38`, Salbeigrün `#D5E2CA`, Himmelblau `#CFDFEE`,
Buttergelb `#F2E3B6`, Kirschblüte `#EAD1D7`, Flieder `#DED5EB`, Apricot `#EED5C0`,
Erledigt `#61896A`. Schrift Nunito, **lokal** (kein CDN). Keine Verläufe, kaum Schatten.
Große Touch-Flächen (≥ 48 px), wenig Text, nie Information nur durch Farbe
(Symbol + Beschriftung). Normale Emojis für Selbsteinschätzungen. Animationen kurz,
nie dauerhaft, `prefers-reduced-motion` beachten, kein Konfetti. Keine Funktion nur
per Maus/Hover/Rechtsklick. Safe-Areas beachten. Navigation fest unten:
Woche · Aufgaben · Arbeiten · Heute · Ich.

## 4. Technische Architektur
React + TypeScript (strict) + Vite, PWA via `vite-plugin-pwa`, IndexedDB via `idb`,
Validierung via `ajv`. Kein Backend, kein Tracking, keine externen Dienste, keine Konten.
Hosting: GitHub Pages unter Unterpfad **`/eigenwaerts/`** (Vite `base`, Manifest
`scope/start_url`, Service Worker, Datenabrufe müssen den Unterpfad berücksichtigen).
Struktur: `src/{components,features/*,storage,types,hooks,utils,styles}`,
`public/{icons,illustrations,fonts,data/weeks}`, `schemas/`, `tests/`.
Service Worker: App-Shell precache; **`public/data/` niemals precachen**
(NetworkFirst), damit neue Wochenpläne nicht von altem Cache blockiert werden.
Update-Strategie `prompt` (kein stilles Neuladen mitten in der Nutzung).
Entscheidungen werden in `docs/entscheidungen.md` festgehalten.

## 5. GitHub-Workflow
Branch `main` → GitHub Actions (`.github/workflows/deploy.yml`): typecheck, test,
build, Deploy nach Pages. Commits klein und thematisch (Deutsch oder Englisch,
konsistent). Nie Secrets, nie persönliche Daten, nie Fotos committen.

## 6. Wochenplan-JSON und wöchentlicher Import
Schema: `schemas/week.schema.json` (verbindlich), Index: `public/data/index.json`.
Dateien: `public/data/weeks/<JJJJ>-KW<WW>.json`. Der Programmcode wird für den
wöchentlichen Import **nicht** geändert.
Ablauf: Nutzer übergibt Foto des Wochenplans separat → Claude extrahiert (Fach,
Aufgabe, Buch/Heft, Seiten, Übungsnummern, Abgabedatum, Pflicht/freiwillig,
Klassenarbeiten, Themen, Mitteilungen) → **zeigt die erkannten Angaben zur
Kontrolle** → nach Bestätigung JSON erzeugen, gegen Schema validieren, Index
aktualisieren, committen/pushen. **Nichts erfinden**: Unbekanntes bleibt `null`/leer.
Korrekturen erhöhen `revision`; Aufgaben-IDs bleiben stabil
(`<weekId>-<FACHKÜRZEL>-<NN>`). Fotos nie ins Repo. Namen von Kind, Schule, Klasse
und Lehrkräften nie in die JSON-Dateien.

## 7. Datenschutz
Alle persönlichen Daten (Name, Alter, Klasse, Avatar, Interessen, Zeiten, Termine,
Pakete, Planung, Reflexionen, Historie) bleiben **ausschließlich lokal** in
IndexedDB. Nichts davon in Repo, Logs, Tests oder Beispieldaten – dort nur
anonymisierte Fantasiedaten. Lokaler Export/Import als Backup. Hinweis an
Nutzer: Löschen von Website-Daten löscht die lokalen Daten.

## 8. Datenmigrationen
IndexedDB-Schema versioniert, Migrationen als geordnete Liste, **immer additiv und
verlustfrei**, jede Migration mit Test (Daten vor/nach). Export-Format trägt
`schemaVersion`; Import älterer Versionen migriert. Importierte Wochenpläne werden
lokal als Snapshot gespeichert (vergangene Wochen unabhängig von Online-Dateien).
Revisionen überschreiben nie persönliche Planung: Konflikte anzeigen, Kind entscheidet.

## 9. Testanforderungen
`npm run typecheck` und `npm test` müssen vor jedem Commit grün sein.
Datenlogik (Import, Duplikate, Konflikte, Zerlegung ohne Seitenverlust,
Kollisionsregeln, Migrationen, Export/Import) per Vitest; zentrale Interaktionen
(Touch-Drag, Größenänderung, 15-Min-Raster) per Playwright (Chromium/WebKit mit
Touch-Emulation). Abnahmefälle: siehe Produktkonzept §26 (20 Fälle).
Ehrlich dokumentieren, was nur im Browser/Emulator geprüft wurde und was
ein echtes iPad erfordert.

## 10. Arbeitsweise
Phasen in Reihenfolge, nach jeder Phase testen und diesen Abschnitt aktualisieren.
Keine Mock-ups statt echter Komponenten. Technische Entscheidungen pragmatisch im
Sinne der Vision treffen und dokumentieren.

## 11. Entwicklungsstand
- [x] Phase 1 Technische Grundlage (Gerüst, Deploy-Workflow, Modelle, IndexedDB mit Migrationen, Schema+Validierung, Backup, Designsystem, Icons, App-Rahmen mit Navigation; 43 Tests grün)
- [x] Phase 2 Interaktiver Wochenkalender (Ziehen per Long-Press, Größenänderung, 15-Min-Raster, Hort-Verschachtelung, Kollisionsregeln, Rückgängig, Serien-Ausnahmen; 139 Unit- + 18 Browser-Tests, `npm run test:e2e` lokal, nur Chromium-Emulation)
- [x] Phase 3 Aufgabenverwaltung (Wochenplan-Update + lokaler JSON-Import, manuelle Aufgaben, Schere, Zeitschätzung, Pakete, Leiste „Noch einzuplanen“, Status, Konflikte; 218 Unit- + 38 Browser-Tests, nur Chromium-Emulation)
- [x] Phase 4 Onboarding und Profil (Kennenlernreise mit Zwischenspeicherung, Tab „Ich“: Profil, Einstellungen, Personalisierung, Lernprofil, Datensicherung/Zurückspielen/Löschen, Lieblingsfarbe live, Profilbild nur lokal; 291 Unit- + 60 Browser-Tests, nur Chromium-Emulation)
- [x] Phase 5 Klassenarbeiten (Tab „Arbeiten“, Lernpakete aus Themen bzw. freier Eingabe, Tageshinweis/Zeitmarke ohne erfundene Uhrzeit, Selbsteinschätzung, Prüfungsreflexion ohne Noten, Rückgriff, Konflikte; 347 Unit- + 80 Browser-Tests, nur Chromium-Emulation)
- [x] Phase 6 Tagesansicht und Reflexion (Tab „Heute“: Tagesliste mit Hort-Verschachtelung, Abhaken, offene Aufgaben mit drei Wegen ohne Automatik, Fortschrittszeilen ohne Prozent, freiwillige Tagesreflexion inkl. Arbeitszeit, Zusammenfassung; 399 Unit- + 102 Browser-Tests, nur Chromium-Emulation)
- [x] Phase 7 Wochenbuch und Entwicklung (Wochenrückblick mit freiwilliger Wochenreflexion, Ideen bei der Montagsplanung, Wochenbuch mit Mini-Kalender offline, „Meine Entdeckungen“ regelbasiert mit Bestätigen/Ändern/Ablehnen/Löschen, Neubewertung nach ca. 4–6 Wochen mit Gegenüberstellung ohne Scores; 464 Unit- + 122 Browser-Tests, nur Chromium-Emulation)
- [x] Phase 8 PWA-Feinschliff, QA, Doku (Service-Worker-Fehler bei `data/` behoben, Update-Hinweis wartet auf Ruhe, Import-Validierung der Reflexionsfelder, Abnahme-Matrix `docs/abnahme.md` mit 20 Fällen, Zugänglichkeits-/Datenschutz-Sweep, `npm run smoke`, README; 474 Unit- + 131 Browser-Tests, nur Chromium-Emulation)

Offene Punkte: Phase 8 (Installation als Home-Bildschirm-App, Start im Flugmodus, Update der installierten App, VoiceOver, Speicherräumung durch iPadOS – keine `storage.persist()`-Anfrage; Checkliste in docs/abnahme.md) steht auf echtem iPad aus; Phase 7 (lange Sheets scrollen, Bildschirmtastatur bei eigener Idee/Entdeckung, Paketzeilen mit CSS `:has()`, Safe-Areas) nur im Emulator geprüft; Phase 6 (Tippen vs. Scrollen in der Tagesliste, Minutenfeld mit Bildschirmtastatur, Sheets/Dialoge, Safe-Areas) nur im Emulator geprüft; Phase 5 (Ziehen von Lernpaketen, Zeitmarke antippen, Datum-/Zeitfelder) nur im Emulator geprüft; Foto-/Dateiauswahl, Download/Teilen-Menü und Bildschirmtastatur auf iPad-Safari (Phase 4); Phase-2/3-Interaktion (inkl. Ziehen aus der Paketleiste, Dateiauswahl, Dialoge) (Long-Press vs. Scrollen, Dialoge, Tastatur) nur im Chromium-Emulator geprüft; Test auf echtem iPad (Safari, Touch-Drag/Scroll-Konflikte) steht aus;
GitHub Pages muss in den Repo-Einstellungen auf „GitHub Actions“ als Quelle gestellt werden.
