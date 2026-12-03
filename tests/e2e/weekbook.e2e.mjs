// Browser-Tests für Wochenbuch, Wochenrückblick, Montagsplanung, „Meine Entdeckungen“ und
// langfristige Entwicklung (Phase 7, Stufe 2) mit Touch-Emulation (Chromium).
// Fester Tag: Mittwoch, 2. Dezember 2026 (KW 49). Vergangene Wochen werden direkt in
// IndexedDB angelegt – alles Fantasiedaten, keine echten Personen, Schulen oder Pläne.
// Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIEWPORTS, chromium, newTouchPage, readStore, seed, sleep } from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, '../../test-results');
const shotsDir = process.env.E2E_SHOTS ?? null;

const T = '2026-11-20T07:00:00.000Z';
const base = (id) => ({ id, schemaVersion: 1, createdAt: T, updatedAt: T });

// ------------------------------------------------------------------ Fantasiedaten
const series = (id, title, kind, collisionClass, weekdays, startTime, endTime) => ({
  ...base(id),
  title,
  kind,
  collisionClass,
  weekdays,
  startTime,
  endTime,
  validFrom: '2026-09-01',
  validUntil: null,
  exceptionDates: [],
  active: true,
});

const event = (id, title, date, startTime, endTime, packageRef = null, kind = 'aufgabe') => ({
  ...base(id),
  title,
  kind,
  collisionClass: kind === 'aufgabe' ? 'aufgabe' : 'exklusiv',
  date,
  startTime,
  endTime,
  recurringEventId: null,
  packageRef,
  hortContainerId: null,
  notes: null,
});

const assignment = (taskId, subject, description, pages, required, dueDate = null) => ({
  ...base(`2026-KW48:${taskId}`),
  source: 'import',
  sourceTaskId: taskId,
  weekId: '2026-KW48',
  revision: 1,
  subject,
  material: subject === 'Mathematik' ? 'Mathebuch' : 'Arbeitsheft',
  description,
  pages,
  exercises: [],
  required,
  dueDate,
  importedAt: T,
  withdrawn: null,
});

const pkg = (taskId, pages, status, calendarEventId, required = true) => ({
  ...base(`paket:2026-KW48:${taskId}`),
  assignmentId: `2026-KW48:${taskId}`,
  weekId: '2026-KW48',
  title: null,
  pages,
  plannedMinutes: 30,
  estimatedAt: T,
  required,
  status,
  order: 0,
  calendarEventId,
  completedAt: status === 'geschafft' ? '2026-11-23T14:30:00.000Z' : null,
});

const daily = (date, fields) => ({
  ...base(`tagesreflexion:${date}`),
  date,
  mood: null,
  wentWell: null,
  wasHard: null,
  helpedMe: null,
  packageIds: [],
  ...fields,
});

const weekly = (weekId, fields) => ({
  ...base(`wochenreflexion:${weekId}`),
  weekId,
  mood: null,
  proudOf: null,
  wasHard: null,
  nextWeekIdea: null,
  ...fields,
});

const MA = 'paket:2026-KW48:2026-KW48-MA-01';
const DE = 'paket:2026-KW48:2026-KW48-DE-01';

/** Eine vergangene Woche (KW 48), eine Woche davor (KW 47) und ein Tagesrückblick in KW 49. */
export const PAST = {
  subjects: [
    { ...base('fach:mathe'), name: 'Mathe', shortName: 'Ma', color: '--color-sky', icon: null, importNames: ['Mathematik'], archived: false },
    { ...base('fach:deutsch'), name: 'Deutsch', shortName: 'De', color: '--color-blossom', icon: null, importNames: ['Deutsch'], archived: false },
  ],
  recurringEvents: [
    series('serie:schule', 'Schule', 'schule', 'exklusiv', [1, 2, 3, 4, 5], '08:00', '13:00'),
    series('serie:hort', 'Hort', 'hort', 'rahmen', [1, 2, 3, 4], '13:00', '16:00'),
  ],
  calendarEvents: [
    event('paket-ev:kw48-ma', 'Mathe S. 10–12', '2026-11-23', '14:00', '14:30', { type: 'assignmentPackage', id: MA }),
    event('paket-ev:kw48-de', 'Deutsch S. 8', '2026-11-24', '15:00', '15:30', { type: 'assignmentPackage', id: DE }),
    event('termin:kw48-schwimmen', 'Schwimmen', '2026-11-25', '16:30', '17:30', null, 'sport'),
  ],
  assignments: [
    assignment('2026-KW48-MA-01', 'Mathematik', 'Seiten 10 bis 12 bearbeiten', [10, 11, 12], true, '2026-11-27'),
    assignment('2026-KW48-DE-01', 'Deutsch', 'Lesetext auf Seite 8', [8], true),
    assignment('2026-KW48-MA-02', 'Mathematik', 'Freiwillige Knobelaufgabe', [13], false),
  ],
  assignmentPackages: [
    pkg('2026-KW48-MA-01', [10, 11, 12], 'geschafft', 'paket-ev:kw48-ma'),
    pkg('2026-KW48-DE-01', [8], 'angefangen', 'paket-ev:kw48-de'),
    pkg('2026-KW48-MA-02', [13], 'offen', null, false),
  ],
  exams: [
    {
      ...base('EX-2026-11-26-SU'),
      source: 'import',
      weekId: '2026-KW48',
      revision: 1,
      firstWeekId: '2026-KW48',
      weekIds: ['2026-KW48'],
      subject: 'Sachunterricht',
      date: '2026-11-26',
      time: null,
      title: 'Sachkundetest',
      topics: ['Wetter'],
      notes: null,
      importedAt: T,
      withdrawn: null,
    },
  ],
  weekSnapshots: [
    {
      ...base('snapshot:2026-KW48:1'),
      weekId: '2026-KW48',
      revision: 1,
      sourceSchemaVersion: 1,
      startDate: '2026-11-23',
      endDate: '2026-11-27',
      importedAt: T,
      data: {
        schemaVersion: 1,
        revision: 1,
        weekId: '2026-KW48',
        startDate: '2026-11-23',
        endDate: '2026-11-27',
        tasks: [],
        exams: [],
        announcements: ['Am Freitag ist Wandertag.'],
      },
    },
  ],
  dailyReflections: [
    daily('2026-11-18', { satisfaction: 5, helpedOptions: ['pause'] }),
    daily('2026-11-24', { satisfaction: 3, difficulty: 'mittel', helpedOptions: ['pause'], workedMinutes: 40 }),
    daily('2026-11-26', { satisfaction: 5, helpedOptions: ['pause', 'ruhe'] }),
    daily('2026-12-01', { satisfaction: 3 }),
  ],
  weeklyReflections: [
    weekly('2026-KW48', { satisfaction: 5, freeTime: 3, splitting: 5, nextWeekOptions: ['kleinere-pakete'], nextWeekOwn: 'Mehr Pausen machen', showInPlanning: null }),
  ],
};

/** Ein Lernprofil vom Kennenlernen, lange genug her für eine Wiederholung. */
export const SNAPSHOT = {
  learningProfiles: [
    {
      ...base('lernprofil:kennenlernen'),
      date: '2026-10-15',
      assessments: [
        { dimension: 'hausaufgaben-gern', value: 3 },
        { dimension: 'dranbleiben', value: 1 },
        { dimension: 'alleine-arbeiten', value: 3 },
        { dimension: 'anfangen', value: 5 },
        { dimension: 'einteilen', value: 3 },
      ],
      subjectAssessments: [{ subjectId: 'fach:mathe', value: 5 }],
      note: null,
    },
  ],
};

// ------------------------------------------------------------------ Hilfen
let currentViewport = '';
async function shot(page, name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await sleep(350);
  await page.screenshot({ path: path.join(shotsDir, `${currentViewport}-${name}.png`) });
}

/** Ganze Seite eines Sheets (scrollt den Inhalt in Abschnitten). */
async function sheetShots(page, sheetName, name) {
  if (!shotsDir) return;
  const inner = page.locator(`dialog[data-sheet="${sheetName}"] .sheet__inner`);
  const total = await inner.evaluate((el) => el.scrollHeight);
  const view = await inner.evaluate((el) => el.clientHeight);
  let i = 0;
  for (let y = 0; y < total && i < 6; y += Math.max(200, view - 80), i++) {
    await inner.evaluate((el, top) => el.scrollTo(0, top), y);
    await shot(page, `${name}-${i + 1}`);
  }
  await inner.evaluate((el) => el.scrollTo(0, 0));
}

async function openTab(page, id) {
  await page.locator(`.tabbar__item[data-tab="${id}"]`).click();
  if (id === 'woche') await page.waitForSelector('.planner__grid[data-status="ready"]');
  if (id === 'ich') await page.waitForSelector('.me[data-status="ready"]');
}

const sheet = (page, name) => page.locator(`dialog[data-sheet="${name}"]`);

async function openTile(page, id) {
  await openTab(page, 'ich');
  await page.locator(`[data-tile="${id}"]`).click();
  await sheet(page, id).waitFor();
}

async function waitForStore(page, store, predicate, timeoutMs = 8000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await readStore(page, store);
    if (predicate(value)) return value;
    if (Date.now() > until) throw new Error(`Zeitüberschreitung beim Warten auf ${store}: ${JSON.stringify(value).slice(0, 400)}`);
    await sleep(80);
  }
}

/** Alle sichtbaren Knöpfe im Sheet sind groß genug (Touch). */
async function assertTouchTargets(page, sheetName) {
  const small = await sheet(page, sheetName)
    .locator('button:visible, label.wbk-choice:visible, label.wbk-smiley__opt:visible')
    .evaluateAll((els) => els.map((e) => [e.textContent.trim().slice(0, 30), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 48));
  assert.deepEqual(small, [], `kleine Touch-Flächen in ${sheetName}`);
}

function assertCalm(text) {
  assert.doesNotMatch(text, /%|beste|Rangliste|Punkte|Streak|Abzeichen|Note\b|zu spät|überfällig|schlecht|falsch/i, 'keine Wertung, keine Prozent');
}

/** Alle Anfragen nach dem Start mitschreiben (Wochenbuch und Ich sollen keine Daten laden). */
function trackRequests(page) {
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  return urls;
}
function assertNoDataRequests(urls, origin) {
  const bad = urls.filter((u) => u.includes('/data/') || !u.startsWith(origin));
  assert.deepEqual(bad, [], 'keine Netzwerk-Zugriffe auf Daten oder fremde Dienste');
}

const tests = [];
const test = (name, fn, options = {}) => tests.push({ name, fn, ...options });

// ------------------------------------------------------------------ Wochenbuch
test('Wochenbuch: Liste neueste zuerst, Detail einer vergangenen Woche, ohne Netz-Zugriffe', async ({ page, baseUrl }) => {
  // Die stille Update-Prüfung beim App-Start (nicht Teil des Wochenbuchs) abwarten.
  await page.waitForRequest(/data\/index\.json/, { timeout: 3000 }).catch(() => undefined);
  await sleep(200);
  const urls = trackRequests(page);
  await openTab(page, 'ich');
  const tile = page.locator('[data-tile="wochenbuch"]');
  assert.doesNotMatch(await tile.innerText(), /Kommt später/);
  await tile.click();
  const s = sheet(page, 'wochenbuch');
  await s.locator('[data-weekbook-list]').waitFor();
  const ids = await s.locator('.wbk-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-week')));
  assert.deepEqual(ids, ['2026-KW49', '2026-KW48', '2026-KW47'], 'neueste Woche zuerst');
  const kw49 = s.locator('.wbk-card[data-week="2026-KW49"]');
  assert.match(await kw49.innerText(), /Läuft gerade/);
  const kw48 = s.locator('.wbk-card[data-week="2026-KW48"]');
  const cardText = await kw48.innerText();
  assert.match(cardText, /KW 48 · 23\. Nov – 29\. Nov/);
  assert.match(cardText, /1 von 2 Pflichtaufgaben geschafft/);
  assert.match(cardText, /Wochenrückblick ausgefüllt/);
  assertCalm(cardText);
  // Mini-Kalender wird nachgeladen (Schule, Hort, Pakete, Termin)
  await kw48.locator('.wbk-mini__block').first().waitFor();
  assert.ok((await kw48.locator('.wbk-mini__block').count()) >= 5);
  assert.equal(await kw48.locator('.wbk-mini__block--aufgabe .wbk-check').count(), 1, 'erledigtes Paket mit Haken');
  await assertTouchTargets(page, 'wochenbuch');
  await sheetShots(page, 'wochenbuch', '10-wochenbuch-liste');

  await kw48.locator('[data-open-week="2026-KW48"]').click();
  const detail = s.locator('[data-week-detail="2026-KW48"]');
  await detail.waitFor();
  assert.match(await s.locator('.wbk-detail__title').innerText(), /KW 48/);
  const text = await detail.innerText();
  assertCalm(text);
  // Aufgaben mit Paketen und Stand (Symbol + Text)
  const ma = detail.locator('[data-task="2026-KW48:2026-KW48-MA-01"]');
  assert.match(await ma.innerText(), /Seiten 10 bis 12 bearbeiten/);
  assert.match(await ma.innerText(), /Abgabe Fr, 27\. Nov/);
  assert.match(await ma.locator('.wbk-task__status').innerText(), /geschafft/);
  assert.match(await ma.locator(`[data-package="${MA}"]`).innerText(), /Mo, 23\. Nov · 14:00–14:30/);
  assert.match(await detail.locator('[data-task="2026-KW48:2026-KW48-DE-01"] .wbk-task__status').innerText(), /angefangen/);
  const optional = detail.locator('[data-task="2026-KW48:2026-KW48-MA-02"]');
  assert.match(await optional.innerText(), /freiwillig/);
  assert.match(await optional.innerText(), /Nicht eingeplant/);
  assert.match(await optional.locator('.wbk-task__status').innerText(), /offen/);
  // Klassenarbeit ohne erfundene Uhrzeit, Mitteilung aus dem lokalen Schnappschuss
  assert.match(await detail.locator('[data-exam="EX-2026-11-26-SU"]').innerText(), /Do, 26\. Nov · Uhrzeit unbekannt/);
  assert.match(text, /Am Freitag ist Wandertag\./);
  // Zahlen ohne Wertung
  assert.match(text, /1 von 2 Pflichtaufgaben geschafft/);
  assert.match(text, /Noch 1 Pflichtaufgabe offen/);
  // Tages- und Wochenreflexion
  assert.equal(await detail.locator('[data-day-reflection]').count(), 2);
  assert.match(await detail.locator('[data-day-reflection="2026-11-24"]').innerText(), /Pausen|Pause/);
  assert.match(text, /Kleinere Aufgabenpakete machen/);
  assert.match(text, /„Mehr Pausen machen“/);
  await sheetShots(page, 'wochenbuch', '11-wochenbuch-detail');

  // Wochenrückblick aus dem Detail und zurück
  await detail.locator('[data-action="open-week-review"]').click();
  await s.locator('[data-week-review="2026-KW48"]').waitFor();
  assert.match(await s.locator('[data-week-review="2026-KW48"]').innerText(), /Wochenrückblick ergänzen/);
  await shot(page, '12-wochenbuch-rueckblick');
  await s.locator('[data-action="weekbook-back"]').click();
  await detail.waitFor();
  await s.locator('[data-action="weekbook-back"]').click();
  await s.locator('[data-weekbook-list]').waitFor();
  await s.locator('[data-action="close"]').click();
  await s.waitFor({ state: 'detached' });
  assertNoDataRequests(urls, new URL(baseUrl).origin);
});

test('Wochenbuch offline weiter lesbar', async ({ page, context }) => {
  await context.setOffline(true);
  await openTile(page, 'wochenbuch');
  const s = sheet(page, 'wochenbuch');
  await s.locator('[data-open-week="2026-KW48"]').click();
  const detail = s.locator('[data-week-detail="2026-KW48"]');
  await detail.waitFor();
  assert.match(await detail.innerText(), /Seiten 10 bis 12 bearbeiten/);
  assert.match(await detail.innerText(), /Am Freitag ist Wandertag\./);
  await context.setOffline(false);
});

// ------------------------------------------------------------------ Wochenrückblick
async function openReviewFromPlanner(page) {
  await openTab(page, 'woche');
  await page.locator('[data-action="week-review"]').click();
  const s = sheet(page, 'wochenrueckblick');
  await s.locator('[data-week-review="2026-KW49"][data-mode="summary"]').waitFor();
  return s;
}

const step = (s) => s.locator('[data-weekly-reflection]').getAttribute('data-reflection-step');
const kw49Reflection = async (page) => (await readStore(page, 'weeklyReflections')).find((r) => r.weekId === '2026-KW49') ?? null;

test('Wochenrückblick im Wochenkalender: komplett beantworten und später ändern', async ({ page }) => {
  const s = await openReviewFromPlanner(page);
  const summaryText = await s.innerText();
  assertCalm(summaryText);
  assert.match(summaryText, /Wochenrückblick/);
  await shot(page, '20-rueckblick-zahlen');
  await s.locator('[data-action="weekly-reflection-start"]').click();
  await s.locator('[data-weekly-reflection]').waitFor();
  assert.equal(await step(s), 'satisfaction');
  await assertTouchTargets(page, 'wochenrueckblick');
  await shot(page, '21-rueckblick-frage1');

  // Antwort wird sofort gespeichert
  await s.locator('.wbk-smiley__opt', { hasText: 'Zufrieden' }).click();
  await waitForStore(page, 'weeklyReflections', (list) => list.some((r) => r.weekId === '2026-KW49' && r.satisfaction === 5));
  await s.locator('[data-action="reflect-next"]').click();
  assert.equal(await step(s), 'freeTime');
  await s.locator('.wbk-smiley__opt', { hasText: 'Ein bisschen' }).click();
  await s.locator('[data-action="reflect-next"]').click();
  await s.locator('.wbk-smiley__opt', { hasText: 'Teilweise' }).click();
  await s.locator('[data-action="reflect-next"]').click();
  assert.equal(await step(s), 'nextWeek');

  // „Alles ungefähr genauso“ steht nur allein
  await s.locator('.wbk-choice', { hasText: 'Meine Aufgaben besser verteilen' }).click();
  await waitForStore(page, 'weeklyReflections', (l) => l.some((r) => r.weekId === '2026-KW49' && r.nextWeekOptions?.join() === 'besser-verteilen'));
  await s.locator('.wbk-choice', { hasText: 'Kleinere Aufgabenpakete machen' }).click();
  await s.locator('.wbk-choice', { hasText: 'Alles ungefähr genauso machen' }).click();
  await waitForStore(page, 'weeklyReflections', (l) => l.some((r) => r.weekId === '2026-KW49' && r.nextWeekOptions?.join() === 'genauso'));
  assert.equal(await s.locator('.wbk-choice--checked', { hasText: 'besser verteilen' }).count(), 0);
  await s.locator('.wbk-choice', { hasText: 'Kleinere Aufgabenpakete machen' }).click();
  await s.locator('.wbk-choice', { hasText: 'Eigene Idee' }).click();
  await s.locator('.wbk-choices__other').fill('Mehr draußen spielen');
  await shot(page, '22-rueckblick-naechste-woche');
  await s.locator('[data-action="reflect-next"]').click(); // Fertig
  await s.locator('[data-review-notice]').waitFor();
  assert.match(await s.locator('[data-review-notice]').innerText(), /Danke fürs Zurückschauen/);
  const saved = await kw49Reflection(page);
  assert.equal(saved.satisfaction, 5);
  assert.equal(saved.freeTime, 3);
  assert.equal(saved.splitting, 3);
  assert.deepEqual(saved.nextWeekOptions, ['kleinere-pakete']);
  assert.equal(saved.nextWeekOwn, 'Mehr draußen spielen');
  const answers = await s.locator('.wbk-answers').innerText();
  assert.match(answers, /Zufrieden/);
  assert.match(answers, /„Mehr draußen spielen“/);
  await sheetShots(page, 'wochenrueckblick', '23-rueckblick-fertig');

  // Jederzeit änderbar: erste Frage anders beantworten, Rest überspringen
  await s.locator('[data-action="weekly-reflection-edit"]').click();
  await s.locator('.wbk-smiley__opt', { hasText: 'Es ging' }).click();
  await waitForStore(page, 'weeklyReflections', (l) => l.some((r) => r.weekId === '2026-KW49' && r.satisfaction === 3));
  for (let i = 0; i < 4; i++) await s.locator('[data-action="reflect-skip"]').click();
  await s.locator('[data-week-review][data-mode="summary"]').waitFor();
  const after = await kw49Reflection(page);
  assert.equal(after.satisfaction, 3);
  assert.equal(after.nextWeekOwn, 'Mehr draußen spielen', 'Überspringen ändert nichts');
  assert.equal((await readStore(page, 'weeklyReflections')).filter((r) => r.weekId === '2026-KW49').length, 1);
});

test('Wochenrückblick überspringen speichert nichts', async ({ page }) => {
  const s = await openReviewFromPlanner(page);
  await s.locator('[data-action="weekly-reflection-start"]').click();
  for (let i = 0; i < 3; i++) await s.locator('[data-action="reflect-skip"]').click();
  // halb getippte eigene Idee wird beim Überspringen nicht gespeichert
  await s.locator('.wbk-choice', { hasText: 'Eigene Idee' }).click();
  await s.locator('.wbk-choices__other').fill('Nur getippt');
  await s.locator('[data-action="reflect-skip"]').click();
  await s.locator('[data-review-notice]').waitFor();
  assert.match(await s.locator('[data-review-notice]').innerText(), /alles übersprungen/);
  await sleep(200);
  assert.equal(await kw49Reflection(page), null, 'kein Datensatz');
  assert.equal(await s.locator('[data-action="weekly-reflection-start"]').count(), 1, 'jederzeit wieder möglich');
  await s.locator('[data-action="close"]').click();
  await s.waitFor({ state: 'detached' });
});

// ------------------------------------------------------------------ Montagsplanung
test('Montagsplanung: Ideen der Vorwoche zeigen, schließen und ausblenden, ohne Umplanung', async ({ page }) => {
  await openTab(page, 'woche');
  const before = await readStore(page, 'calendarEvents');
  const ideas = page.locator('[data-planning-ideas="2026-KW48"]');
  await ideas.waitFor();
  const text = await ideas.innerText();
  assert.match(text, /Das wolltest du diese Woche anders machen/);
  assert.match(text, /Kleinere Aufgabenpakete machen/);
  assert.match(text, /Mehr Pausen machen/);
  assertCalm(text);
  const heights = await ideas.locator('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  assert.ok(heights.every((h) => h >= 48));
  await shot(page, '30-montagsplanung-ideen');

  // Schließen: nur für jetzt
  await ideas.locator('[data-action="ideas-close"]').click();
  await ideas.waitFor({ state: 'detached' });
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await ideas.waitFor();

  // Nicht mehr zeigen: gemerkt
  await ideas.locator('[data-action="ideas-hide"]').click();
  await ideas.waitFor({ state: 'detached' });
  await waitForStore(page, 'weeklyReflections', (l) => l.some((r) => r.weekId === '2026-KW48' && r.showInPlanning === false));
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await sleep(300);
  assert.equal(await ideas.count(), 0);
  assert.deepEqual(await readStore(page, 'calendarEvents'), before, 'nichts wurde umgeplant');
  const r = (await readStore(page, 'weeklyReflections')).find((x) => x.weekId === '2026-KW48');
  assert.deepEqual(r.nextWeekOptions, ['kleinere-pakete'], 'Antworten bleiben erhalten');
});

// ------------------------------------------------------------------ Entdeckungen
test('Entdeckungen: Vorschlag aus eigenen Angaben bestätigen, ändern und löschen', async ({ page }) => {
  await openTile(page, 'entdeckungen');
  const s = sheet(page, 'entdeckungen');
  const suggestion = s.locator('[data-insight-suggestion]');
  await suggestion.waitFor();
  const text = await suggestion.innerText();
  assert.match(text, /Das ist in deinen Rückblicken aufgefallen/);
  assert.match(text, /Du hast mehrmals erzählt, dass dir Pausen geholfen haben\./);
  assertCalm(text);
  await assertTouchTargets(page, 'entdeckungen');
  await shot(page, '40-entdeckung-vorschlag');

  await suggestion.locator('[data-action="insight-confirm"]').click();
  const mine = s.locator('[data-insights-mine]');
  await mine.waitFor();
  assert.equal(await suggestion.count(), 0);
  assert.match(await mine.innerText(), /Bestätigt/);
  let [stored] = await readStore(page, 'insights');
  assert.equal(stored.status, 'bestaetigt');
  assert.equal(stored.ruleId, 'pausen-geholfen');

  // Mit eigenen Worten
  await mine.locator('[data-action="insight-edit"]').click();
  await mine.locator('textarea').fill('Kurze Pausen helfen mir beim Lesen.');
  await mine.locator('[data-action="insight-save"]').click();
  await s.locator('.wbk-insight__text', { hasText: 'Kurze Pausen helfen mir beim Lesen.' }).waitFor();
  assert.match(await mine.innerText(), /Mit deinen Worten/);
  [stored] = await readStore(page, 'insights');
  assert.equal(stored.status, 'geaendert');
  assert.equal(stored.text, 'Kurze Pausen helfen mir beim Lesen.');
  await shot(page, '41-entdeckung-geaendert');

  // Löschen mit Rückfrage
  await mine.locator('[data-action="insight-delete"]').click();
  await mine.locator('[data-action="insight-delete-yes"]').click();
  await s.locator('[data-insights-empty]').waitFor();
  assert.deepEqual(await readStore(page, 'insights'), []);
  const settings = (await readStore(page, 'settings'))[0];
  assert.ok(settings.insightRuleMemos.some((m) => m.ruleId === 'pausen-geholfen' && m.closedAt), 'nur textloser Merkzettel');
  assert.doesNotMatch(JSON.stringify(settings), /Pausen helfen/);
});

test('Entdeckungen: Passt nicht und eigene Entdeckung', async ({ page }) => {
  await seed(page, {
    insights: [
      {
        ...base('entdeckung:ruhe'),
        text: 'Du hast mehrmals erzählt, dass dir Ruhe beim Arbeiten geholfen hat.',
        ruleId: 'ruhe-geholfen',
        sources: [{ type: 'dailyReflection', id: 'tagesreflexion:2026-11-26' }],
        status: 'vorgeschlagen',
        decidedAt: null,
      },
    ],
  });
  await openTile(page, 'entdeckungen');
  const s = sheet(page, 'entdeckungen');
  const suggestion = s.locator('[data-insight-suggestion]');
  await suggestion.waitFor();
  assert.match(await suggestion.innerText(), /Ruhe beim Arbeiten/);
  assert.equal((await readStore(page, 'insights')).length, 1, 'höchstens ein offener Vorschlag');
  await suggestion.locator('[data-action="insight-reject"]').click();
  await s.locator('[data-insight-message]', { hasText: 'wird nicht mehr gezeigt' }).waitFor();
  assert.equal(await suggestion.count(), 0);
  assert.equal((await readStore(page, 'insights', 'entdeckung:ruhe')).status, 'abgelehnt');

  const form = s.locator('[data-own-insight]');
  await form.locator('textarea').fill('Ich mag es, mit Mathe anzufangen.');
  await form.locator('button[type="submit"]').click();
  await s.locator('.wbk-insight__text', { hasText: 'Ich mag es, mit Mathe anzufangen.' }).waitFor();
  const own = (await readStore(page, 'insights')).find((i) => i.ruleId === null);
  assert.equal(own.status, 'bestaetigt');
  assert.deepEqual(own.sources, [{ type: 'selbst' }]);
  await shot(page, '42-entdeckung-eigene');
  // Erneut öffnen: abgelehnte bleibt weg, eigene bleibt
  await s.locator('[data-action="close"]').click();
  await s.waitFor({ state: 'detached' });
  await openTile(page, 'entdeckungen');
  await sheet(page, 'entdeckungen').locator('[data-insights-mine]').waitFor();
  assert.doesNotMatch(await sheet(page, 'entdeckungen').innerText(), /Ruhe beim Arbeiten/);
});

// ------------------------------------------------------------------ Entwicklung
test('Neubewertung: „Später“ fragt vorerst nicht wieder', async ({ page }) => {
  await seed(page, SNAPSHOT);
  await openTab(page, 'ich');
  const invite = page.locator('[data-reassess]');
  await invite.waitFor();
  assert.match(await invite.innerText(), /Magst du ein paar Fragen von früher noch einmal beantworten\?/);
  await shot(page, '50-ich-einladung');
  await invite.locator('[data-action="reassess-later"]').click();
  await invite.waitFor({ state: 'detached' });
  const settings = (await readStore(page, 'settings'))[0];
  assert.equal(settings.learningCheckInPostponedOn, '2026-12-02');
  assert.equal((await readStore(page, 'learningProfiles')).length, 1, 'nichts gespeichert');
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await openTab(page, 'ich');
  await sleep(300);
  assert.equal(await invite.count(), 0);
});

test('Neubewertung: „Ja“ beantworten, früher und heute nebeneinander', async ({ page }) => {
  await seed(page, SNAPSHOT);
  await openTab(page, 'ich');
  await page.locator('[data-action="reassess-accept"]').click();
  const s = sheet(page, 'entwicklung');
  await s.waitFor();
  const questions = s.locator('[data-checkin-question]');
  assert.equal(await questions.count(), 4, 'drei Lernfragen und ein Fach');
  await assertTouchTargets(page, 'entwicklung');
  await shot(page, '51-neubewertung-fragen');
  // Eine Frage anders, eine gleich, Rest ausgelassen
  await s.locator('[data-checkin-question="lernen:dranbleiben"] .onb-smiley').nth(1).click();
  await s.locator('[data-checkin-question="lernen:anfangen"] .onb-smiley').nth(2).click();
  await s.locator('[data-action="save"]').click();
  await s.locator('[data-checkin-result="saved"]').waitFor();
  const snapshots = await readStore(page, 'learningProfiles');
  assert.equal(snapshots.length, 2);
  const fresh = snapshots.find((x) => x.id !== 'lernprofil:kennenlernen');
  assert.equal(fresh.date, '2026-12-02');
  assert.deepEqual(
    fresh.assessments.map((a) => `${a.dimension}=${a.value}`).sort(),
    ['anfangen=5', 'dranbleiben=3'],
  );
  const dev = s.locator('[data-development]');
  await dev.waitFor();
  const text = await dev.innerText();
  assert.match(text, /Früher/);
  assert.match(text, /Heute/);
  assert.match(text, /Deine Einschätzung hat sich verändert\./);
  assert.match(text, /Deine Einschätzung ist gleich geblieben\./);
  assert.doesNotMatch(text, /besser|schlechter|Punkte|%/);
  await sheetShots(page, 'entwicklung', '52-neubewertung-vergleich');
  await s.locator('[data-action="close"]').click();
  await s.waitFor({ state: 'detached' });
  await sleep(200);
  assert.equal(await page.locator('[data-reassess]').count(), 0, 'danach keine Einladung');

  // Im Wochenbuch: „Meine Entwicklung“
  await page.locator('[data-tile="wochenbuch"]').click();
  const wb = sheet(page, 'wochenbuch');
  await wb.locator('[data-development] [data-dimension="lernen:dranbleiben"]').waitFor();
});

// ------------------------------------------------------------------ Leerer Zustand
test(
  'Leerer Zustand: freundlich, ohne Vorschläge und ohne Ideen',
  async ({ page }) => {
    await openTab(page, 'woche');
    await sleep(200);
    assert.equal(await page.locator('[data-planning-ideas]').count(), 0);
    await page.locator('[data-action="week-review"]').click();
    const review = sheet(page, 'wochenrueckblick');
    await review.locator('[data-week-review][data-mode="summary"]').waitFor();
    assert.match(await review.innerText(), /Für diese Woche gibt es noch keine Einträge\./);
    await review.locator('[data-action="close"]').click();
    await review.waitFor({ state: 'detached' });

    await openTile(page, 'wochenbuch');
    const wb = sheet(page, 'wochenbuch');
    await wb.locator('[data-weekbook-empty]').waitFor();
    assert.match(await wb.innerText(), /Hier sammeln sich deine Wochen/);
    assert.equal(await wb.locator('[data-development]').count(), 0);
    await shot(page, '60-wochenbuch-leer');
    await wb.locator('[data-action="close"]').click();
    await wb.waitFor({ state: 'detached' });

    await page.locator('[data-tile="entdeckungen"]').click();
    const ins = sheet(page, 'entdeckungen');
    await ins.locator('[data-insights-empty]').waitFor();
    assert.match(await ins.innerText(), /Hier sammelst du, was du über dein Lernen entdeckst\./);
    assert.equal(await ins.locator('[data-own-insight]').count(), 1);
    assert.deepEqual(await readStore(page, 'insights'), [], 'ohne Angaben keine Aussage');
    await shot(page, '61-entdeckungen-leer');
    assert.equal(await page.locator('[data-reassess]').count(), 0);
  },
  { seed: false },
);

// ------------------------------------------------------------------ Ablauf
export async function runWeekbookTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  const only = process.env.E2E_GREP ? new RegExp(process.env.E2E_GREP) : null;
  const selected = only ? tests.filter((t) => only.test(t.name)) : tests;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of selected) {
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        currentViewport = vpName;
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          if (t.seed !== false) await seed(page, PAST);
          await t.fn({ page, cdp, context, baseUrl, viewport: vpName });
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
          const file = path.join(resultsDir, `weekbook-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${selected.length * 2} Wochenbuch-Browser-Tests bestanden.` : `\n${failed} Wochenbuch-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
