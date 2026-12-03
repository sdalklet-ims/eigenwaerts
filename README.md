# eigenwärts. – Meine Zeit. Mein Plan.

eigenwärts. ist eine kindgerechte Web-App (PWA) für das iPad. Sie unterstützt
Grundschulkinder, zunächst in der 3. Klasse, dabei, ihre Zeit selbst zu planen,
Aufgaben zu erledigen und darüber nachzudenken, wie sie lernen. Die App enthält
keine Fachinhalte. Sie vermittelt eine Denkweise, keinen Kalender.

Die App nimmt dem Kind die Organisation nicht ab. Sie bringt ihm das Organisieren
bei, damit es Selbstorganisation und selbstreguliertes Lernen einübt.

## Inhalt

- [Vision und Zyklus](#vision-und-zyklus)
- [Pädagogische Grundsätze](#pädagogische-grundsätze)
- [Bewusst nicht enthalten](#bewusst-nicht-enthalten)
- [Funktionen je Tab](#funktionen-je-tab)
- [Installation und lokaler Start](#installation-und-lokaler-start)
- [Build](#build)
- [Tests und Typecheck](#tests-und-typecheck)
- [Deployment auf GitHub Pages](#deployment-auf-github-pages)
- [PWA auf dem iPad installieren](#pwa-auf-dem-ipad-installieren)
- [Wöchentlicher Aufgabenimport](#wöchentlicher-aufgabenimport)
- [Datensicherung und Datenschutz](#datensicherung-und-datenschutz)
- [Technische Einschränkungen und offene Punkte](#technische-einschränkungen-und-offene-punkte)
- [Technik](#technik)
- [Projektstruktur](#projektstruktur)
- [Dokumentation](#dokumentation)

## Vision und Zyklus

Das Kind arbeitet in einem Kreislauf, den die App durchgehend unterstützt:

**Planen → Handeln → Reflektieren → Verstehen → Anpassen**

- **Planen:** Das Kind legt fest, wann und in welcher Reihenfolge es Aufgaben erledigt.
- **Handeln:** Es arbeitet und hakt ab, was geschafft ist.
- **Reflektieren:** Es schaut zurück, wie der Tag oder die Woche gelaufen ist.
- **Verstehen:** Die App zeigt, was sich aus den eigenen Angaben ablesen lässt, vorsichtig und nur auf Wunsch.
- **Anpassen:** Das Kind plant beim nächsten Mal um, mit eigenen Entscheidungen.

## Pädagogische Grundsätze

Die folgenden Grundsätze sind verbindlich (siehe `CLAUDE.md`, Abschnitt 2):

- Autonomie statt Fremdsteuerung
- Struktur statt Druck
- Kompetenzerleben statt Leistungsbewertung
- Selbstreflexion statt Fremdbewertung
- sichtbarer Fortschritt statt künstlicher Belohnung
- Flexibilität statt starrer Pflichterfüllung
- eigene Entscheidungen statt automatischer Organisation

Die Sprache ist kurz, freundlich und spricht das Kind mit dem Vornamen an. Sie
bewertet nie. Hilfe holen gilt nie als negativ. Erkenntnisse zeigt die App nur
aus echten Angaben des Kindes. Gibt es keine Daten, gibt es auch keine Aussage.

## Bewusst nicht enthalten

Die folgenden Elemente sind laut Projektvorgabe verboten und kommen in der App
nicht vor:

- Punkte, virtuelle Währungen, materielle Belohnungen und Belohnungswelten
- Ranglisten, Streaks, verlorene Serien und Abzeichen
- Bestrafungen, Schulnoten und Leistungsdruck
- manipulative Gamification
- elterliche Überwachung und ein separater Elternbereich
- psychologische Diagnosen oder Persönlichkeitsbewertungen
- automatische Umplanung und automatische Aufteilungsvorschläge (Version 1)
- KI-APIs
- Backend, Tracking, externe Dienste und Benutzerkonten

Erlaubt sind sachliche Fortschrittsanzeigen mit konkreten Zahlen, grüne Haken und
kurze positive Animationen.

## Funktionen je Tab

Die Navigation ist fest unten angeordnet: **Woche · Aufgaben · Arbeiten · Heute · Ich**.
Jeder Tab besteht aus Symbol und Beschriftung.

### Woche

Interaktiver Wochenkalender. Termine und Aufgabenpakete lassen sich per Long-Press
ziehen und in der Größe ändern. Das Raster hat 15-Minuten-Schritte. Hort-Zeiten
werden verschachtelt dargestellt. Kollisionsregeln verhindern unbeabsichtigte
Überschneidungen. Änderungen lassen sich rückgängig machen. Serien können für
einzelne Termine Ausnahmen bekommen. Tippt das Kind auf einen Klassenarbeits-Hinweis
im Kalender, springt die App zur entsprechenden Arbeit im Tab „Arbeiten“.

### Aufgaben

- Aufgaben aus dem Wochenplan, eigene Aufgaben und Aufgabenpakete
- Aufgaben einplanen, mit der Schere zerlegen (ohne Seitenverlust) und die Zeitschätzung anpassen
- Leiste „Noch einzuplanen“ für Pakete, die noch keinen Platz im Kalender haben
- Status je Paket: offen, angefangen, geschafft
- Button „Datei laden“: lokaler Import einer Wochenplan-Datei (JSON)
- Button „Nach neuem Wochenplan schauen“: Abgleich mit `data/index.json` und Laden nur neuer oder geänderter Wochen
- Bereich „Änderungen im Wochenplan“: Konflikte, über die das Kind selbst entscheidet
  (übernehmen oder beibehalten). Eine höhere `revision` überschreibt nie bereits
  eingeplante oder erledigte Pakete.

### Arbeiten

Vorbereitung auf Klassenarbeiten, ohne Noten:

- Lernpakete aus Themen des Wochenplans oder aus freier Eingabe
- Tageshinweis und Zeitmarke, ohne erfundene Uhrzeit
- Selbsteinschätzung mit Emoji-Auswahl
- Reflexion nach der Prüfung, ohne Noten
- Rückgriff auf vergangene Arbeiten
- Konflikte bei Änderungen der Klassenarbeiten im Wochenplan

### Heute

- Tagesliste mit Hort-Verschachtelung und Abhaken
- Offene Aufgaben, die das Kind auf drei Wegen behandeln kann. Die App verschiebt nichts automatisch.
- Fortschrittszeilen mit konkreten Zahlen, ohne Prozentangaben
- Freiwillige Tagesreflexion, optional mit Arbeitszeit
- Tageszusammenfassung

### Ich

- **Mein Profil:** Name, Alter, Klasse, Interessen und Profilbild (nur lokal gespeichert)
- **Einstellungen:** Tageszeiten und Länge einer Lernzeit
- **Personalisierung:** Lieblingsfarbe (wirkt sofort) und eigene Fächer
- **Lernprofil:** Antworten auf „Wie ich lerne“. Die Kennenlernreise beim ersten Start speichert Zwischenstände.
- **Wochenbuch:** Wochenrückblick mit freiwilliger Wochenreflexion, Ideen für die Montagsplanung und ein Mini-Kalender. Das Wochenbuch funktioniert offline.
- **Meine Entdeckungen:** Regelbasierte Erkenntnisse aus den eigenen Angaben. Das Kind kann sie bestätigen, ändern, ablehnen oder löschen. Eigene Entdeckungen sind möglich.
- **Entwicklung:** Nach etwa vier bis sechs Wochen wird eine Neubewertung angeboten. Die App stellt die Antworten gegenüber, ohne Punkte oder Scores.
- **Datensicherung:** Sicherung als Datei speichern, Sicherung zurückholen oder alle Daten auf diesem Gerät löschen. Das Löschen braucht eine zweistufige Bestätigung.

## Installation und lokaler Start

Voraussetzung ist eine aktuelle Node.js-Version. Die GitHub Action nutzt Node 22.

```bash
npm ci
npm run dev
```

`npm run dev` startet den Vite-Entwicklungsserver. Da `base` auf `/eigenwaerts/`
steht, lautet die Adresse nach dem Start (Standardport 5173, falls frei):

```
http://localhost:5173/eigenwaerts/
```

## Build

```bash
npm run build
```

Der Befehl führt zuerst `tsc -b` aus (Typecheck) und baut danach mit `vite build`
das Verzeichnis `dist/`. Zum Testen des gebauten Stands dient:

```bash
npm run preview
```

## Tests und Typecheck

| Befehl | Zweck |
| --- | --- |
| `npm run typecheck` | TypeScript-Prüfung (`tsc -b --noEmit`) |
| `npm test` | Unit-Tests mit Vitest (einmaliger Lauf) |
| `npm run test:watch` | Vitest im Watch-Modus |
| `npm run test:e2e` | Baut die App und führt die Browser-Tests aus |
| `npm run smoke` | Prüft nach `npm run build`, dass alle Pfade unter `/eigenwaerts/` erreichbar sind, `data/` nicht im Precache liegt und keine fremden Adressen im Build stehen |

Vor jedem Commit müssen `npm run typecheck` und `npm test` grün sein.

### Unit-Tests (Vitest)

Vitest läuft mit der jsdom-Umgebung. Getestet werden die Datenlogik (Import,
Duplikate, Konflikte, Zerlegung ohne Seitenverlust, Kollisionsregeln, Migrationen,
Export und Import) sowie die Wochenplan-Validierung. Die Testdateien liegen unter
`tests/` und `src/` (Muster `*.test.ts` und `*.test.tsx`).

### Browser-Tests (Playwright)

`npm run test:e2e` führt `npm run build` aus und startet anschließend
`node tests/e2e/run.mjs`. Das Skript startet `vite preview` auf Port 4179 (über
die Variable `E2E_PORT` änderbar) und führt die Testdateien für die einzelnen Bereiche aus.

Playwright ist **nicht** in `package.json` aufgeführt. Die Hilfsdatei
`tests/e2e/helpers.mjs` lädt es per `require('playwright')`, und die Datei
kommentiert: Playwright ist global installiert (`NODE_PATH`). Getestet wird nur mit
Chromium.

Umgebungsvariablen für die Browser-Tests:

| Variable | Wirkung |
| --- | --- |
| `E2E_ONLY` | Führt nur einen Bereich aus: `calendar`, `homework`, `profile`, `exams`, `daily` oder `weekbook` |
| `E2E_GREP` | Regulärer Ausdruck, um einzelne Tests auszuwählen (wirkt in den Bereichen `exams`, `daily` und `weekbook`) |
| `E2E_SHOTS` | Ordner, in den die Screenshots geschrieben werden |
| `E2E_PORT` | Port für `vite preview` (Standard 4179) |

Beispiele:

```bash
E2E_ONLY=calendar npm run test:e2e
E2E_ONLY=exams E2E_GREP="Konflikt" npm run test:e2e
E2E_ONLY=homework E2E_SHOTS=/pfad/zu/screenshots npm run test:e2e
```

Die Browser-Tests laufen nicht in der GitHub Action, weil dort keine Browser garantiert sind.

## Deployment auf GitHub Pages

Die App wird unter dem Unterpfad `/eigenwaerts/` veröffentlicht:

**https://sdalklet-ims.github.io/eigenwaerts/**

Damit das Deployment funktioniert, muss die Quelle einmalig in den Repository-Einstellungen
auf **„GitHub Actions“** gesetzt werden (Settings → Pages → Source). Ohne diese Einstellung
wird der Workflow zwar ausgeführt, die Seite aber nicht veröffentlicht.

Der Workflow `.github/workflows/deploy.yml` (Name „Test, Build und Deploy (GitHub Pages)“)
läuft bei jedem Push auf `main` und manuell über `workflow_dispatch`. Er besteht aus zwei Jobs:

1. **build** (Ubuntu, Node 22):
   1. `actions/checkout@v4`
   2. `actions/setup-node@v4` mit npm-Cache
   3. `npm ci`
   4. `npm run typecheck`
   5. `npm test`
   6. `npm run build`
   7. `actions/upload-pages-artifact@v3` lädt `dist` hoch
2. **deploy** (nach `build`): `actions/deploy-pages@v4` veröffentlicht den Stand auf GitHub Pages.

Nur ein Stand auf `main` wird veröffentlicht. Die Branch `phase-8-feinschliff` wird
erst nach einem Merge nach `main` ausgeliefert. Schlägt Typecheck oder Test fehl,
erfolgt kein Deployment.

## PWA auf dem iPad installieren

1. Die Adresse `https://sdalklet-ims.github.io/eigenwaerts/` in **Safari** öffnen.
2. Auf das Teilen-Symbol tippen.
3. **„Zum Home-Bildschirm“** wählen.
4. Die App vom Home-Bildschirm starten. Sie öffnet sich dann im Vollbild-Modus (`display: standalone`).

**Updates:** Die Service-Worker-Strategie ist `registerType: 'prompt'`. Ist eine neue
Version verfügbar, zeigt die App oben einen Hinweis „Es gibt eine neue Version von
eigenwärts.“ mit den Buttons „Jetzt aktualisieren“ und „Später“. Ein stilles Neuladen
mitten in der Nutzung gibt es nicht.

Die Wochenplan-Dateien unter `data/` werden nicht in den Precache der App-Shell
aufgenommen, sondern mit der Strategie NetworkFirst geladen. Dadurch verdeckt ein alter
Cache keine neuen Wochenpläne. Bereits geladene Wochen bleiben zusätzlich lokal als Snapshot gespeichert.

## Wöchentlicher Aufgabenimport

Die Wochenpläne liegen als JSON-Dateien im Repository. Die Programmlogik wird für den
Import nicht geändert.

### Ablauf

1. Das Foto des Wochenplans wird separat übergeben. Fotos gehören nie ins Repository.
2. Die erkannten Angaben werden zur **Kontrolle** angezeigt: Fach, Aufgabe, Buch oder
   Heft, Seiten, Übungsnummern, Abgabedatum, Pflicht oder freiwillig,
   Klassenarbeiten, Themen und Mitteilungen.
3. Erst nach Bestätigung wird die JSON-Datei erzeugt.
4. Die Datei wird gegen `schemas/week.schema.json` validiert.
5. `public/data/index.json` wird aktualisiert.
6. Die Änderungen werden committet und nach `main` gepusht.

**Nichts erfinden:** Unbekannte Angaben bleiben `null` oder leer.

### Dateien

- Wochenplan: `public/data/weeks/<JJJJ>-KW<WW>.json`, zum Beispiel `public/data/weeks/2026-KW49.json`
- Index: `public/data/index.json` (Schema: `schemas/index.schema.json`)
- Beispiel: `public/data/weeks/2026-KW49.json` mit anonymisierten Fantasiedaten

### Aufbau einer Wochenplan-Datei

Das Schema ist verbindlich. Wichtige Regeln:

- `schemaVersion` ist `1`. `revision` ist eine ganze Zahl ab `1`.
- `weekId` hat das Format `JJJJ-KWWW`, `startDate` und `endDate` das Format `JJJJ-MM-TT`.
- `tasks` (höchstens 100), `exams` (höchstens 30) und `announcements` (höchstens 50) sind Pflichtfelder.
- Jede Aufgabe hat `id`, `subject`, `material`, `description`, `pages`, `exercises`,
  `required` und `dueDate`. Unbekannte Angaben sind `null` oder leer.
- Aufgaben-ID: `<weekId>-<FACHKÜRZEL>-<NN>`, zum Beispiel `2026-KW49-MA-01`. Das Fachkürzel
  besteht aus 1 bis 6 Großbuchstaben A bis Z (ohne Umlaute). Die laufende Nummer hat 2 oder 3 Ziffern.
  IDs bleiben bei Korrekturen stabil.
- Klassenarbeit: `EX-JJJJ-MM-TT-<FACHKÜRZEL>`, optional mit Zusatznummer (`-1` bis `-99`).
- `revision` erhöht sich bei jeder Korrektur.
- Namen von Kind, Schule, Klasse oder Lehrkräften gehören **nie** in die JSON-Dateien.

Ausschnitt aus dem Beispiel `2026-KW49`:

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "weekId": "2026-KW49",
  "startDate": "2026-11-30",
  "endDate": "2026-12-04",
  "tasks": [
    {
      "id": "2026-KW49-MA-01",
      "subject": "Mathematik",
      "material": "Mathebuch",
      "description": "Seiten 24 bis 27 bearbeiten",
      "pages": [24, 25, 26, 27],
      "exercises": [],
      "required": true,
      "dueDate": null
    }
  ],
  "exams": [],
  "announcements": []
}
```

### Lokaler Import in der App

Im Tab „Aufgaben“ lässt sich eine Wochenplan-Datei über „Datei laden“ lokal in die App
importieren. Der Button „Nach neuem Wochenplan schauen“ prüft `data/index.json` auf neue
oder geänderte Wochen und lädt nur diese. Bei Änderungen an bereits eingeplanten Paketen
entsteht eine Konfliktliste, über die das Kind entscheidet.

### Vor dem Veröffentlichen prüfen

```bash
npm run typecheck
npm test
```

Die Validierung des Wochenplans ist in `tests/validateWeek.test.ts` abgedeckt.

## Datensicherung und Datenschutz

**Alle persönlichen Daten bleiben ausschließlich lokal im Browser des Geräts** (IndexedDB).
Dazu gehören Name, Alter, Klasse, Profilbild, Interessen, Zeiten, Termine, Pakete,
Planung, Reflexionen und Historie. Die App hat kein Backend, kein Tracking, keine
externen Dienste und keine Konten.

Im Tab **„Ich“ → „Datensicherung“** gibt es:

- **Sicherung speichern:** Die App erstellt eine JSON-Datei mit einem Export-Format, das eine `schemaVersion` trägt.
- **Sicherung zurückholen:** Die Datei wird geprüft, danach folgt eine Rückfrage. Der Stand auf dem Gerät wird durch den Stand aus der Datei ersetzt. Vorher sollte man eine aktuelle Sicherung speichern. Ältere Sicherungen werden migriert.
- **Alles löschen:** Nur nach zweistufiger Bestätigung.

Wichtige Hinweise:

- **Regelmäßig sichern.** Das Löschen der Website-Daten löscht die lokalen Daten der App.
- Es gibt keinen automatischen Abgleich zwischen Geräten. Wer die App auf mehreren Geräten nutzt, hat auf jedem Gerät einen eigenen Stand.

## Technische Einschränkungen und offene Punkte

Die folgenden Punkte stehen so im Projekt (`CLAUDE.md`, Abschnitt 11):

- **Getestet nur im Chromium-Emulator.** Die Browser-Tests laufen mit Chromium und Touch-Emulation. Ein echtes iPad mit Safari ist **noch nicht** getestet.
- **Nur im Emulator geprüft:**
  - Long-Press gegen Scrollen, Ziehen von Paketen aus der Paketleiste und Touch-Drag-Konflikte
  - lange Sheets und Dialoge, Scrollen in der Tagesliste, Tippen gegen Scrollen
  - Minutenfelder, Datums- und Zeitfelder, Zeitmarken antippen
  - Bildschirmtastatur bei eigenen Ideen, Entdeckungen und Minutenfeldern
  - Paketzeilen mit CSS `:has()`
  - Safe-Areas
- **Nur auf iPad-Safari zu prüfen:** Foto- und Dateiauswahl, Download- und Teilen-Menü, Bildschirmtastatur.
- **Speicherverhalten auf dem iPad (Safari):** noch nicht auf einem echten Gerät geprüft. Deshalb ist die Datensicherung wichtig.
- **Kein Sync zwischen Geräten.**
- **GitHub Pages** braucht die Einstellung „GitHub Actions“ als Quelle (siehe oben).
- Phase 8 (PWA-Feinschliff, QA, Dokumentation) ist noch in Arbeit.

Was genau geprüft wurde und was ein echtes iPad erfordert, steht in
[`docs/abnahme.md`](docs/abnahme.md).

## Technik

- React 19 mit TypeScript (strict), gebaut mit Vite
- PWA über `vite-plugin-pwa`, Service Worker mit `prompt`-Update
- IndexedDB über `idb`, mit versionierten, additiven Migrationen
- Validierung über `ajv` (inkl. `ajv-formats`) gegen `schemas/week.schema.json`
- Schrift Nunito, lokal über `@fontsource/nunito` und `public/fonts/` eingebunden (kein CDN)
- Tests mit Vitest (jsdom) und Browser-Tests mit Playwright (Chromium)

Hosting: GitHub Pages unter `/eigenwaerts/`. Der Vite-Parameter `base`, das Manifest
(`scope`, `start_url`) und die Datenabrufe nutzen diesen Unterpfad.

Der Service Worker legt die App-Shell (JS, CSS, HTML, Schriften, PNG und SVG) im Cache
ab. `public/data/` ist ausgenommen.

## Projektstruktur

```
eigenwaerts/
├── .github/workflows/deploy.yml   # Test, Build und Deploy nach GitHub Pages
├── docs/
│   ├── entscheidungen.md          # Entscheidungsprotokoll
│   └── logo-source.webp           # Vorlage für die Icons
├── public/
│   ├── data/
│   │   ├── index.json             # Index der veröffentlichten Wochenpläne
│   │   └── weeks/                 # Wochenpläne, z. B. 2026-KW49.json
│   ├── fonts/                     # Nunito (lokal)
│   └── icons/                     # App-Icons und Apple-Touch-Icon
├── schemas/
│   ├── week.schema.json           # verbindliches Schema der Wochenpläne
│   └── index.schema.json          # Schema des Index
├── src/
│   ├── features/                  # calendar, homework, exams, daily, weekbook, profile, onboarding
│   ├── hooks/                     # z. B. Datenbank-Provider, Update-Hinweis
│   ├── storage/                   # IndexedDB, Migrationen, Export und Import, Wochenimport
│   ├── styles/
│   ├── types/
│   ├── utils/                     # Datum, IDs, Validierung
│   ├── App.tsx                    # Navigation und App-Rahmen
│   └── main.tsx
├── tests/                         # Vitest-Tests, Fixtures und Browser-Tests (tests/e2e)
├── CLAUDE.md                      # verbindliche Projektanweisung
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts                 # base, PWA, Workbox, Manifest
```

Der Ordner `dist/` ist das Build-Ergebnis und steht nicht im Repository. Der Ordner
`private/` ist in `.gitignore` eingetragen und dient für Originalfotos, die nie
eingecheckt werden.

## Dokumentation

- [`CLAUDE.md`](CLAUDE.md): verbindliche Projektanweisung, Prinzipien, Designregeln und Entwicklungsstand
- [`docs/entscheidungen.md`](docs/entscheidungen.md): Entscheidungsprotokoll mit Begründungen und Alternativen
- [`docs/abnahme.md`](docs/abnahme.md): Abnahme und Prüfstand (in Arbeit)

## Beiträge und Commits

- Commits sind klein und thematisch, auf Deutsch oder Englisch, einheitlich in einer Sprache.
- Nie Secrets, nie persönliche Daten und nie Fotos committen.
- Vor jedem Commit: `npm run typecheck` und `npm test` müssen grün sein.
