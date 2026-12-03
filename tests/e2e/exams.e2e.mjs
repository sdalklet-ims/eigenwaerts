// Browser-Tests des Bereichs „Arbeiten“ (Phase 5, Stufe 2) mit Touch-Emulation (Chromium, CDP).
// Wochenplaene kommen per Netzwerk-Mocking (context.route) – alles Fantasiedaten, keine echten
// Personen, Schulen oder Plaene. Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VIEWPORTS,
  WEEK_SEED,
  centerOf,
  chromium,
  newTouchPage,
  readStore,
  routeData,
  seed,
  sleep,
  touchDown,
  touchMoveTo,
  touchUp,
} from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, '../../test-results');
const shotsDir = process.env.E2E_SHOTS ?? null;
const fixture = (name) => JSON.parse(readFileSync(path.resolve(here, '../fixtures', name), 'utf8'));

const PX_PER_HOUR = 80;
const DAY_START = 7 * 60;
const HOLD_MS = 400;
const T = '2026-11-20T10:00:00.000Z';
const EX_MA = 'EX-2026-12-11-MA';
const EX_SU = 'EX-2026-12-09-SU';
const EX_PAST = 'EX-2026-11-27-DE';
const EX_TODAY = 'EX-2026-12-02-EN';

// ---------------------------------------------------------------- Fantasie-Wochenplaene
/** KW49 aus den Fixtures; die Mathearbeit steht dort (wie aus „Mitteilungen“ übernommen). */
function kw49() {
  const plan = fixture('week-2026-KW49.r1.json');
  plan.announcements = ['Am Freitag, 11. Dezember, schreiben wir die Mathearbeit (Einmaleins, Division mit Rest).'];
  return plan;
}

/** KW50: dieselbe Mathearbeit (ohne Uhrzeit) und ein Sachkundetest mit Uhrzeit, Themen unbekannt. */
function kw50(revision = 1, mathTime = null) {
  return {
    schemaVersion: 1,
    revision,
    weekId: '2026-KW50',
    startDate: '2026-12-07',
    endDate: '2026-12-11',
    tasks: [
      {
        id: '2026-KW50-MA-01',
        subject: 'Mathematik',
        material: 'Mathebuch',
        description: 'Übungsseite zur Mathearbeit',
        pages: [30],
        exercises: [],
        required: true,
        dueDate: '2026-12-10',
      },
    ],
    exams: [
      { id: EX_SU, subject: 'Sachunterricht', date: '2026-12-09', time: '13:15', title: 'Sachkundetest', topics: [], notes: null },
      { id: EX_MA, subject: 'Mathematik', date: '2026-12-11', time: mathTime, title: 'Mathearbeit', topics: ['Einmaleins', 'Division mit Rest'], notes: '' },
    ],
    announcements: ['Mitteilung: Am Mittwoch ist der Sachkundetest, am Freitag die Mathearbeit.'],
  };
}

function server({ kw50rev = 0, mathTime = null } = {}) {
  const weeks = [{ weekId: '2026-KW49', file: 'weeks/2026-KW49.json', revision: 1, updatedAt: '2026-12-01T08:00:00Z' }];
  const files = { 'weeks/2026-KW49.json': kw49() };
  if (kw50rev) {
    weeks.push({ weekId: '2026-KW50', file: 'weeks/2026-KW50.json', revision: kw50rev, updatedAt: `2026-12-0${kw50rev}T09:00:00Z` });
    files['weeks/2026-KW50.json'] = kw50(kw50rev, mathTime);
  }
  files['index.json'] = { schemaVersion: 1, weeks };
  return { files };
}

/** Bereits importierte Fantasie-Arbeit (direkt in IndexedDB, wie nach einem frueheren Import). */
function importedExam(id, { date, title, subject, time = null, topics = [] }) {
  return {
    id,
    schemaVersion: 1,
    createdAt: T,
    updatedAt: T,
    source: 'import',
    weekId: '2026-KW48',
    revision: 1,
    firstWeekId: '2026-KW48',
    weekIds: ['2026-KW48'],
    subject,
    date,
    time,
    title,
    topics,
    notes: null,
    importedAt: T,
    withdrawn: null,
  };
}

const PAST_EXAMS = {
  exams: [
    importedExam(EX_PAST, { date: '2026-11-27', title: 'Diktat', subject: 'Deutsch', topics: ['Wörter mit ie'] }),
    importedExam(EX_TODAY, { date: '2026-12-02', title: 'Englisch-Test', subject: 'Englisch', time: '09:00', topics: ['Farben'] }),
  ],
};

function reflection(examId, fields) {
  return {
    id: `pruefungsreflexion:${examId}`,
    schemaVersion: 1,
    createdAt: T,
    updatedAt: T,
    examId,
    date: '2026-11-27',
    feltPrepared: null,
    whatHelped: null,
    nextTime: null,
    practicedCameUp: null,
    planHelped: null,
    feltDuring: null,
    helpedOptions: [],
    helpedOtherText: null,
    nextTimeChoice: null,
    ...fields,
  };
}

// ---------------------------------------------------------------- Hilfen
let currentViewport = '';

async function shot(page, name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await sleep(400); // Einblenden der Sheets abwarten
  await page.screenshot({ path: path.join(shotsDir, `${currentViewport}-${name}.png`) });
}

async function openTab(page, name) {
  await page.locator('.tabbar__item', { hasText: name }).click();
  if (name === 'Arbeiten') await page.waitForSelector('[data-exams][data-status="ready"]');
  else if (name === 'Aufgaben') await page.waitForSelector('.hw-screen[data-status="ready"]');
  else await page.waitForSelector('.planner__grid[data-status="ready"]');
}

async function waitForStore(page, store, predicate, timeoutMs = 10000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await readStore(page, store);
    if (predicate(value)) return value;
    if (Date.now() > until) throw new Error(`Zeitüberschreitung beim Warten auf ${store}`);
    await sleep(100);
  }
}

/** Wartet, bis die stille Pruefung beim Start die Arbeit(en) importiert hat. */
async function waitForExams(page, count) {
  return waitForStore(page, 'exams', (list) => list.length >= count);
}

const card = (page, examId) => page.locator(`[data-exam-id="${examId}"]`);
const sheet = (page, name) => page.locator(`[data-sheet="${name}"]`);

async function closeSheet(page, name, action = 'done') {
  await sheet(page, name).locator(`[data-action="${action}"]`).click();
  await page.waitForFunction((n) => !document.querySelector(`[data-sheet="${n}"]`), name);
}

async function examPackages(page, examId = null) {
  const all = await readStore(page, 'examLearningPackages');
  return (examId ? all.filter((p) => p.examId === examId) : all).sort((a, b) => a.order - b.order);
}

async function examEvents(page) {
  return (await readStore(page, 'calendarEvents')).filter((e) => e.packageRef?.type === 'examLearningPackage');
}

/** Neues Lernpaket frei anlegen (Formular im Add-Sheet). */
async function addFreePackage(page, examId, title, { topic = null, minutes = null } = {}) {
  await card(page, examId).locator('[data-action="add-package"]').first().click();
  const s = sheet(page, 'exam-add');
  await s.waitFor();
  await s.locator('.exam-add__name').fill(title);
  if (topic) {
    await s.locator('.onb-add input').fill(topic);
    await s.locator('.onb-add button[type="submit"]').click();
  }
  if (minutes) await s.locator('.hw-time__chip', { hasText: `${minutes} Min` }).first().click();
  await s.locator('.exam-add button', { hasText: 'Paket anlegen' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="exam-add"]'));
}

async function openPackage(page, packageId) {
  await page.locator(`[data-exams] [data-package-id="${packageId}"]`).click();
  await sheet(page, 'exam-package').waitFor();
}

async function estimate(page, minutes) {
  const s = sheet(page, 'exam-package');
  await s.locator('.hw-time__chip', { hasText: `${minutes} Min` }).first().click();
  await page.waitForFunction((m) => document.querySelector('[data-sheet="exam-package"] .hw-time__chip--selected')?.textContent?.includes(`${m} Min`), minutes);
}

async function pointAt(page, dayIndex, minute) {
  const rect = await page.locator(`[data-day-body][data-day-index="${dayIndex}"]`).boundingBox();
  return { x: rect.x + rect.width * 0.4, y: rect.y + ((minute - DAY_START) / 60) * PX_PER_HOUR };
}

async function scrollTo(page, hour) {
  await page.locator('.cal__scroll').evaluate((el, h) => (el.scrollTop = (h - 7) * 80), hour);
  await sleep(100);
}

/** Paket aus der Leiste per Touch (langes Druecken) an eine Stelle ziehen; liefert das Label waehrend des Ziehens. */
async function dragFromPanel(page, cdp, packageId, target) {
  // Ein Hinweis (Toast) kann im Hochformat über der Leiste liegen – erst schließen.
  if (await page.locator('.toast').count()) await page.locator('.toast .toast__close').click().catch(() => undefined);
  const item = page.locator(`[data-package-drag="${packageId}"]`);
  await item.scrollIntoViewIfNeeded();
  const from = await centerOf(item);
  await touchDown(cdp, from);
  await sleep(HOLD_MS);
  await touchMoveTo(cdp, from, target, 14);
  await sleep(80);
  const label = (await page.locator('[data-drag-label]').count()) ? await page.locator('[data-drag-label]').innerText() : '';
  await touchUp(cdp);
  await sleep(700); // ein Klick direkt nach einer Geste wird (gewollt) verschluckt
  return label;
}

async function nextWeek(page, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.locator('.planner .cal-week-header__btn', { hasText: 'Nächste Woche' }).click();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
  }
  await sleep(150);
}

async function checkForWeeks(page) {
  await openTab(page, 'Aufgaben');
  await page.locator('[data-action="check"]').click();
  await page.waitForFunction(() => /Woche|neuesten Stand|aktualisiert/.test(document.querySelector('[data-notice]')?.textContent ?? ''));
}

const tests = [];
const test = (name, fn, options = {}) => tests.push({ name, fn, options });

// ---------------------------------------------------------------------- (a) Fall 14
test('Update erkennt angekündigte Arbeit, sie erscheint unter „Arbeiten“ und bleibt über Wochen (a, Fall 14)', async ({ page, context }) => {
  await waitForExams(page, 1);
  await openTab(page, 'Arbeiten');
  const ma = card(page, EX_MA);
  await ma.waitFor();
  const text = await ma.innerText();
  assert.match(text, /Mathearbeit/);
  assert.match(text, /Fr 11\. Dez/);
  assert.match(text, /in 9 Tagen/);
  assert.match(text, /Uhrzeit noch nicht bekannt/, 'keine erfundene Uhrzeit');
  assert.match(text, /Einmaleins/);
  assert.match(text, /Noch kein Lernpaket/, 'keine automatischen Pakete');
  assert.equal((await examPackages(page)).length, 0);
  await shot(page, 'arbeiten-tab');

  // Nächste Woche kommt dazu: dieselbe Arbeit (kein Duplikat), ein neuer Test.
  await routeData(context, server({ kw50rev: 1 }));
  await checkForWeeks(page);
  await openTab(page, 'Arbeiten');
  await card(page, EX_SU).waitFor();
  assert.equal(await card(page, EX_MA).count(), 1, 'Mathearbeit nur einmal');
  const exams = await readStore(page, 'exams');
  assert.equal(exams.length, 2);
  assert.deepEqual(exams.find((e) => e.id === EX_MA).weekIds.sort(), ['2026-KW49', '2026-KW50']);
  // Aufsteigend nach Datum: Sachkundetest (9.12.) vor Mathearbeit (11.12.).
  const order = await page.locator('[data-exams] .exams__list [data-exam-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-exam-id')));
  assert.deepEqual(order, [EX_SU, EX_MA]);
  assert.match(await card(page, EX_SU).innerText(), /13:15 Uhr/);
  assert.match(await card(page, EX_SU).innerText(), /Themen sind noch nicht bekannt/);
}, { data: server() });

// ---------------------------------------------------------------------- (b) Fall 15 + (c)
test('Kalender: Tageshinweis ohne Uhrzeit, Zeitmarke nur mit Startzeit, Antippen führt zur Arbeit (b, c, Fall 15)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Woche');
  await nextWeek(page);
  const hint = page.locator(`[data-exam-hint="${EX_MA}"]`);
  await hint.waitFor();
  const friday = page.locator('.cal-col').nth(4);
  assert.equal(await friday.locator(`[data-exam-hint="${EX_MA}"]`).count(), 1, 'Hinweis im Freitagskopf');
  const hintText = await hint.innerText();
  assert.match(hintText, /Mathearbeit/);
  assert.doesNotMatch(hintText, /\d{1,2}:\d{2}/, 'keine erfundene Uhrzeit');
  assert.equal(await page.locator(`[data-exam-mark="${EX_MA}"]`).count(), 0, 'keine Zeitmarke ohne Uhrzeit');
  assert.equal((await readStore(page, 'calendarEvents')).filter((e) => /Mathearbeit/.test(e.title)).length, 0, 'kein Kalendereintrag für die Arbeit');

  const mark = page.locator(`[data-exam-mark="${EX_SU}"]`);
  await mark.waitFor();
  const wednesday = page.locator('.cal-col').nth(2);
  assert.equal(await wednesday.locator(`[data-exam-mark="${EX_SU}"]`).count(), 1, 'Zeitmarke am Mittwoch');
  const markText = await mark.innerText();
  assert.match(markText, /13:15/);
  assert.doesNotMatch(markText, /–|bis/, 'keine Endzeit, keine Dauer');
  // Lage: Oberkante = 13:15
  const body = await page.locator('[data-day-body][data-day-index="2"]').boundingBox();
  const box = await mark.boundingBox();
  assert.ok(Math.abs(box.y - (body.y + ((13 * 60 + 15 - DAY_START) / 60) * PX_PER_HOUR)) <= 3, 'Marke sitzt bei 13:15');
  await scrollTo(page, 12);
  await shot(page, 'kalender-hinweis-marke');

  // Antippen → kurze Info → „Zu Arbeiten“
  await page.locator(`[data-exam-mark="${EX_SU}"] button`).click();
  const info = sheet(page, 'exam-info');
  await info.waitFor();
  assert.match(await info.innerText(), /beginnt/);
  await info.locator('button', { hasText: 'Schließen' }).click();
  await hint.click();
  await info.waitFor();
  assert.match(await info.innerText(), /Uhrzeit noch unbekannt/);
  await info.locator('[data-action="open-exam"]').click();
  await page.waitForSelector('[data-exams][data-status="ready"]');
  await card(page, EX_MA).waitFor();
});

// ---------------------------------------------------------------------- (d)
test('Fall A: Lernpakete aus gewählten Themen; Fall B: Frage und freie Eingabe (d)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  // Fall A
  await card(page, EX_MA).locator('[data-action="add-package"]').click();
  const add = sheet(page, 'exam-add');
  await add.waitFor();
  assert.match(await add.innerText(), /Welche Themen möchtest du üben\?/);
  assert.equal(await add.locator('[data-topics-pick] input:checked').count(), 0, 'nichts vorausgewählt');
  assert.equal(await add.locator('.exam-add__name').inputValue(), '', 'Name leer');
  await shot(page, 'arbeiten-paket-anlegen-themen');
  await add.locator('[data-topics-pick] .onb-chip', { hasText: 'Einmaleins' }).click();
  await add.locator('[data-topics-pick] .onb-chip', { hasText: 'Division mit Rest' }).click();
  await add.locator('[data-action="from-topics"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="exam-add"]'));
  const ma = await examPackages(page, EX_MA);
  assert.deepEqual(ma.map((p) => p.title), ['Einmaleins', 'Division mit Rest']);
  assert.deepEqual(ma.map((p) => p.topics), [['Einmaleins'], ['Division mit Rest']]);
  assert.ok(ma.every((p) => p.estimatedAt === null && p.calendarEventId === null), 'noch nicht geschätzt, nicht eingeplant');
  assert.equal(await card(page, EX_MA).locator('.exam-pkg').count(), 2);
  assert.match(await card(page, EX_MA).innerText(), /0 von 2 Lernpaketen geschafft/);

  // Fall B
  await card(page, EX_SU).locator('[data-action="add-package"]').click();
  await add.waitFor();
  assert.match(await add.innerText(), /Was möchtest du für diese Arbeit üben\?/);
  assert.equal(await add.locator('[data-topics-pick]').count(), 0);
  await shot(page, 'arbeiten-paket-anlegen-frei');
  await page.locator('[data-sheet="exam-add"] [data-action="close"]').click();
  await addFreePackage(page, EX_SU, 'Pflanzen wiederholen', { topic: 'Pflanzen', minutes: 30 });
  const su = await examPackages(page, EX_SU);
  assert.equal(su.length, 1);
  assert.equal(su[0].title, 'Pflanzen wiederholen');
  assert.deepEqual(su[0].topics, ['Pflanzen']);
  assert.equal(su[0].plannedMinutes, 30);
  const exam = await readStore(page, 'exams', EX_SU);
  assert.deepEqual(exam.topics, [], 'Import-Inhalt unverändert');
  assert.deepEqual(exam.local.topics, ['Pflanzen'], 'eigenes Thema lokal ergänzt');
});

// ---------------------------------------------------------------------- (e)
test('Lernpaket schätzen und per Long-Press aus der Leiste ziehen: Raster, Hort, Schule, Zeitmarke, nach der Arbeit, nie doppelt (e)', async ({ page, cdp }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  await addFreePackage(page, EX_MA, 'Einmaleins üben');
  await addFreePackage(page, EX_SU, 'Pflanzen wiederholen', { minutes: 30 });
  const [pkgMa] = await examPackages(page, EX_MA);
  const [pkgSu] = await examPackages(page, EX_SU);

  // Ohne Schätzung startet kein Ziehen – freundlicher Hinweis.
  await openTab(page, 'Woche');
  await page.waitForSelector(`[data-package-drag="${pkgMa.id}"]`);
  assert.match(await page.locator('[data-unplanned]').innerText(), /Für die Arbeit/);
  assert.match(await page.locator(`[data-exam-group="${EX_MA}"]`).innerText(), /Fr 11\. Dez · in 9 Tagen/);
  await scrollTo(page, 14);
  await shot(page, 'kalender-leiste-lernpakete');
  await dragFromPanel(page, cdp, pkgMa.id, await pointAt(page, 2, 15 * 60));
  await page.waitForFunction(() => /Schätz zuerst/.test(document.querySelector('.toast')?.textContent ?? ''));
  assert.equal((await examEvents(page)).length, 0);

  // Schätzen (Antippen öffnet das Lernpaket-Sheet)
  await page.locator(`[data-package-drag="${pkgMa.id}"]`).click();
  await sheet(page, 'exam-package').waitFor();
  await estimate(page, 30);
  await closeSheet(page, 'exam-package');

  // In die Schule: abgelehnt
  await scrollTo(page, 9);
  let label = await dragFromPanel(page, cdp, pkgMa.id, await pointAt(page, 2, 10 * 60));
  assert.match(label, /Hier geht es nicht/);
  assert.equal((await examEvents(page)).length, 0);

  // In den Hort (Mi 13–16): ok, im 15-Min-Raster (Finger 15:10 = Mitte des 30-Min-Pakets → 15:00)
  await scrollTo(page, 14);
  label = await dragFromPanel(page, cdp, pkgMa.id, await pointAt(page, 2, 15 * 60 + 10));
  assert.match(label, /Passt/);
  let events = await waitForStore(page, 'calendarEvents', (l) => l.some((e) => e.packageRef?.type === 'examLearningPackage'));
  events = events.filter((e) => e.packageRef?.type === 'examLearningPackage');
  assert.equal(events.length, 1);
  assert.deepEqual([events[0].date, events[0].startTime, events[0].endTime], ['2026-12-02', '15:00', '15:30']);
  assert.ok(events[0].hortContainerId, 'im Hort');
  assert.equal((await readStore(page, 'examLearningPackages', pkgMa.id)).calendarEventId, events[0].id);
  const blockEl = page.locator(`.cal-block[data-block-id="${events[0].id}"]`);
  await blockEl.waitFor();
  assert.match(await blockEl.innerText(), /Einmaleins üben · Mathearbeit/);
  assert.match((await blockEl.getAttribute('aria-label')) ?? '', /offen/);
  await page.waitForSelector(`[data-package-drag="${pkgMa.id}"]`, { state: 'detached' });
  await shot(page, 'kalender-lernpaket-block');

  // Keine Größen-Griffe am Lernpaket-Block; Antippen öffnet das Lernpaket-Sheet.
  await blockEl.click();
  await sheet(page, 'exam-package').waitFor();
  assert.equal(await page.locator('[data-resize-handle]').count(), 0);
  assert.match(await sheet(page, 'exam-package').innerText(), /Eingeplant: Mittwoch/);
  // Erneutes Einplanen verschiebt nur (nie doppelt)
  await sheet(page, 'exam-package').locator('.daypick__btn').nth(3).click();
  await waitForStore(page, 'calendarEvents', (l) => l.some((e) => e.packageRef?.id === pkgMa.id && e.date === '2026-12-03'));
  assert.equal((await examEvents(page)).length, 1, 'nie doppelt');
  await closeSheet(page, 'exam-package');

  // Nächste Woche: Sachkundetest Mi 9.12. 13:15 – Paket darf die Zeitmarke nicht überdecken.
  await nextWeek(page);
  await scrollTo(page, 12);
  label = await dragFromPanel(page, cdp, pkgSu.id, await pointAt(page, 2, 13 * 60 + 15));
  assert.match(label, /Hier geht es nicht/);
  await page.waitForFunction(() => /beginnt die Arbeit „Sachkundetest“/.test(document.querySelector('.toast')?.textContent ?? ''));
  // Nach der Arbeit (am selben Tag ab 13:15): abgelehnt
  label = await dragFromPanel(page, cdp, pkgSu.id, await pointAt(page, 2, 14 * 60 + 15));
  assert.match(label, /Hier geht es nicht/);
  await page.waitForFunction(() => /Such dir gern eine Zeit davor aus/.test(document.querySelector('.toast')?.textContent ?? ''));
  assert.equal((await examEvents(page)).length, 1);
  // Am Tag davor im Hort: ok
  label = await dragFromPanel(page, cdp, pkgSu.id, await pointAt(page, 1, 14 * 60 + 15));
  assert.match(label, /Passt/);
  await waitForStore(page, 'calendarEvents', (l) => l.some((e) => e.packageRef?.id === pkgSu.id && e.date === '2026-12-08' && e.startTime === '14:00'));
  await shot(page, 'kalender-zeitmarke-lernpaket');
});

// ---------------------------------------------------------------------- (f)
test('Status abhaken, Selbsteinschätzung überspringen und beantworten, Angebot ohne automatisches Paket (f)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  await addFreePackage(page, EX_MA, 'Einmaleins üben', { minutes: 15 });
  const [pkg] = await examPackages(page, EX_MA);
  await openPackage(page, pkg.id);
  const s = sheet(page, 'exam-package');
  await s.locator('[data-status="geschafft"]').click();
  await s.locator('[data-self-assessment]').waitFor();
  assert.match(await s.innerText(), /Wie sicher fühlst du dich jetzt\?/);
  assert.match(await s.innerText(), /kein Test/);
  assert.equal((await readStore(page, 'examLearningPackages', pkg.id)).status, 'geschafft');
  await shot(page, 'arbeiten-selbsteinschaetzung');
  await s.locator('[data-self-assessment] button', { hasText: 'Überspringen' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-self-assessment]'));
  assert.equal((await readStore(page, 'examLearningPackages', pkg.id)).selfAssessments ?? undefined, undefined, 'Überspringen speichert nichts');

  // Noch einmal: 😐 → nur ein Angebot
  await s.locator('[data-status="offen"]').click();
  await waitForStore(page, 'examLearningPackages', (l) => l.find((p) => p.id === pkg.id)?.status === 'offen');
  await s.locator('[data-status="geschafft"]').click();
  await s.locator('[data-self-assessment]').waitFor();
  await s.locator('[data-self-assessment] .onb-smiley', { hasText: 'Kann ich teilweise' }).click();
  await s.locator('.exam-assess__follow').waitFor();
  assert.match(await s.innerText(), /Möchtest du noch eine Lerneinheit einplanen\?/);
  const stored = await waitForStore(page, 'examLearningPackages', (l) => (l.find((p) => p.id === pkg.id)?.selfAssessments ?? []).length === 1);
  assert.equal(stored.find((p) => p.id === pkg.id).selfAssessments[0].value, 3);
  assert.equal((await examPackages(page)).length, 1, 'kein automatisches Paket');
  await shot(page, 'arbeiten-angebot');
  await s.locator('.exam-assess__follow button', { hasText: 'Ja, einplanen' }).click();
  const add = sheet(page, 'exam-add');
  await add.waitFor();
  assert.equal(await add.locator('.exam-add__name').inputValue(), '', 'Formular leer, nichts vorbelegt');
  assert.equal(await add.locator('[data-topics-pick] input:checked').count(), 0);
  assert.equal((await examPackages(page)).length, 1, 'auch jetzt kein neues Paket');
  await add.locator('[data-action="close"]').click();
  // Fortschritt sachlich
  await page.waitForFunction((id) => /1 von 1 Lernpaket geschafft/.test(document.querySelector(`[data-exam-id="${id}"]`)?.textContent ?? ''), EX_MA);
});

// ---------------------------------------------------------------------- (g) Fall 16
test('Rückblick: komplett, teilweise, übersprungen, unabhängig vom Paketstatus, später ansehbar (g, Fall 16)', async ({ page }) => {
  await seed(page, PAST_EXAMS);
  await openTab(page, 'Arbeiten');
  // Kommende Arbeit (Mathearbeit) hat noch keinen Rückblick-Einstieg.
  await card(page, EX_MA).waitFor();
  assert.equal(await card(page, EX_MA).locator('[data-action="reflect"]').count(), 0);
  // Heute: Rückblick möglich – mit offenem Lernpaket (unabhängig vom Stand).
  await addFreePackage(page, EX_TODAY, 'Farben üben');
  const today = card(page, EX_TODAY);
  await today.locator('[data-action="reflect"]').click();
  const r = sheet(page, 'exam-reflection');
  await r.waitFor();
  assert.match(await r.innerText(), /Hier gibt es keine Noten\./);
  assert.doesNotMatch(await r.innerText(), /Note:|Ergebnis|Punkte/);
  await shot(page, 'arbeiten-rueckblick');
  // Nur EIN Überspringen-Knopf je Schritt
  assert.equal(await r.locator('button', { hasText: 'Überspringen' }).count(), 1);
  // Teilweise: zwei Antworten, dann abbrechen
  await r.locator('.onb-smiley', { hasText: 'Gut vorbereitet' }).click();
  await r.locator('.exam-reflect__actions button', { hasText: 'Weiter' }).click();
  await r.locator('[data-reflection-step="practicedCameUp"]').waitFor();
  assert.equal(await r.locator('button', { hasText: 'Überspringen' }).count(), 1);
  await r.locator('.exam-level', { hasText: 'Teilweise' }).click();
  await r.locator('[data-action="close-reflection"]').click();
  let refl = await waitForStore(page, 'examReflections', (l) => l.some((x) => x.examId === EX_TODAY && x.practicedCameUp === 'teilweise'));
  refl = refl.find((x) => x.examId === EX_TODAY);
  assert.equal(refl.feltPrepared, 5);
  assert.equal(refl.planHelped, null);
  assert.equal((await examPackages(page, EX_TODAY))[0].status, 'offen', 'Paketstatus unverändert');

  // Komplett ergänzen: ansehen → ändern → alle Fragen
  await today.locator('[data-action="reflect"]').click();
  await r.locator('[data-reflection-view]').waitFor();
  assert.match(await r.innerText(), /Gut vorbereitet/);
  assert.match(await r.innerText(), /Nicht beantwortet/);
  await r.locator('[data-action="edit-reflection"]').click();
  const next = () => r.locator('.exam-reflect__actions button', { hasText: /Weiter|Fertig/ }).click();
  await next(); // 1 (bleibt)
  await next(); // 2 (bleibt)
  await r.locator('[data-reflection-step="planHelped"]').waitFor();
  await r.locator('.exam-level', { hasText: 'Ja' }).click();
  await next();
  await r.locator('.onb-smiley', { hasText: 'Es ging' }).click();
  await next();
  await r.locator('[data-reflection-step="helpedOptions"]').waitFor();
  await r.locator('.exam-choice', { hasText: 'Kleine Lernpakete' }).click();
  await r.locator('.exam-choice', { hasText: 'Etwas anderes' }).click();
  await r.locator('[data-reflection-step="helpedOptions"] input[type="text"]').fill('Karteikarten');
  await next();
  await r.locator('.exam-choice', { hasText: 'Früher anfangen' }).click();
  await next();
  await r.locator('[data-reflection-done]').waitFor();
  assert.match(await r.innerText(), /Danke!/);
  await r.locator('[data-action="close-reflection"]').click();
  refl = (await waitForStore(page, 'examReflections', (l) => l.some((x) => x.examId === EX_TODAY && x.nextTimeChoice === 'frueher-anfangen'))).find(
    (x) => x.examId === EX_TODAY,
  );
  assert.deepEqual(
    [refl.feltPrepared, refl.practicedCameUp, refl.planHelped, refl.feltDuring, refl.helpedOptions, refl.helpedOtherText, refl.nextTimeChoice],
    [5, 'teilweise', 'ja', 3, ['kleine-pakete', 'anderes'], 'Karteikarten', 'frueher-anfangen'],
  );
  assert.equal((await readStore(page, 'examReflections')).length, 1, 'ein Datensatz je Arbeit');

  // Übersprungen: vergangene Arbeit, Einladung → alles überspringen → nichts gespeichert
  const invite = page.locator(`[data-invite="${EX_PAST}"]`);
  await invite.waitFor();
  await invite.locator('button', { hasText: 'Ja, gern' }).click();
  await r.waitFor();
  for (let i = 0; i < 6; i++) await r.locator('.exam-reflect__actions button', { hasText: 'Überspringen' }).click();
  await r.locator('[data-reflection-done]').waitFor();
  assert.match(await r.innerText(), /alles übersprungen/);
  await r.locator('[data-action="close-reflection"]').click();
  assert.equal((await readStore(page, 'examReflections')).filter((x) => x.examId === EX_PAST).length, 0, 'Überspringen speichert nichts');

  // Später ansehbar (nach Neuladen)
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await openTab(page, 'Arbeiten');
  await card(page, EX_TODAY).locator('[data-action="reflect"]', { hasText: 'ansehen' }).click();
  await r.locator('[data-reflection-view]').waitFor();
  const view = await r.innerText();
  assert.match(view, /Karteikarten/);
  assert.match(view, /Früher anfangen/);
  await shot(page, 'arbeiten-rueckblick-ansicht');
});

// ---------------------------------------------------------------------- (h)
test('Rückgriff beim ersten Lernpaket: mit eigenen Antworten ein Hinweis, ohne Daten nichts (h)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  // Ohne Daten: kein Hinweis
  await card(page, EX_MA).locator('[data-action="add-package"]').click();
  await sheet(page, 'exam-add').waitFor();
  await sleep(300);
  assert.equal(await page.locator('[data-recall]').count(), 0, 'keine Daten → keine Aussage');
  await page.locator('[data-sheet="exam-add"] [data-action="close"]').click();

  // Mit eigener früherer Antwort
  await seed(page, { ...PAST_EXAMS, examReflections: [reflection(EX_PAST, { nextTimeChoice: 'oefter-kurz', helpedOptions: ['wiederholen'] })] });
  await openTab(page, 'Arbeiten');
  await card(page, EX_SU).locator('[data-action="add-package"]').click();
  await page.locator('[data-recall="naechstes-mal"]').waitFor();
  assert.match(await page.locator('[data-recall="naechstes-mal"]').innerText(), /öfter kurz üben/);
  assert.match(await page.locator('[data-recall="hat-geholfen"]').innerText(), /Wiederholen/);
  await shot(page, 'arbeiten-rueckgriff');
  await page.locator('[data-recall="naechstes-mal"] button', { hasText: 'Ja, probiere ich' }).click();
  await page.waitForSelector('[data-recall="naechstes-mal"]', { state: 'detached' });
  assert.equal((await examPackages(page)).length, 0, 'Rückgriff legt nichts an');
  await page.locator('[data-sheet="exam-add"] [data-action="close"]').click();
  // Nach dem ersten Paket gibt es keinen Rückgriff mehr für diese Arbeit.
  await addFreePackage(page, EX_SU, 'Pflanzen');
  await card(page, EX_SU).locator('[data-action="add-package"]').click();
  await sheet(page, 'exam-add').waitFor();
  await sleep(300);
  assert.equal(await page.locator('[data-recall]').count(), 0);
});

// ---------------------------------------------------------------------- (i)
test('Manuelle Arbeit anlegen, ergänzen, löschen; importierte ergänzen ohne den Import zu ändern (i)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  await page.locator('[data-action="new-exam"]').click();
  const e = sheet(page, 'exam-edit');
  await e.waitFor();
  assert.ok(await e.locator('input[type="checkbox"]').isChecked(), 'Uhrzeit unbekannt ist Vorgabe');
  await shot(page, 'arbeiten-neue-arbeit');
  await e.locator('[data-action="save"]').click();
  await e.locator('[data-errors]').waitFor();
  assert.match(await e.locator('[data-errors]').innerText(), /Fach|Tag|heißt/);
  await e.locator('input[type="date"]').fill('2026-12-10');
  const texts = e.locator('input[type="text"]');
  await texts.nth(0).fill('Vokabeltest');
  await texts.nth(1).fill('Englisch');
  await e.locator('.onb-add input').fill('Tiere');
  await e.locator('.onb-add button[type="submit"]').click();
  await e.locator('[data-action="save"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="exam-edit"]'));
  const manual = (await readStore(page, 'exams')).find((x) => x.source === 'manual');
  assert.ok(manual);
  assert.deepEqual([manual.title, manual.subject, manual.date, manual.time, manual.topics], ['Vokabeltest', 'Englisch', '2026-12-10', null, ['Tiere']]);
  const mc = card(page, manual.id);
  await mc.waitFor();
  assert.match(await mc.innerText(), /Uhrzeit noch nicht bekannt/);

  // Ergänzen: Uhrzeit
  await mc.locator('[data-action="edit-exam"]').click();
  await e.waitFor();
  await e.locator('input[type="checkbox"]').uncheck();
  await e.locator('input[type="time"]').fill('10:00');
  await e.locator('[data-action="save"]').click();
  await waitForStore(page, 'exams', (l) => l.find((x) => x.id === manual.id)?.time === '10:00');
  await mc.waitFor();
  assert.match(await mc.innerText(), /10:00 Uhr/);

  // Löschen mit Rückfrage (Nein, dann Ja)
  await mc.locator('[data-action="edit-exam"]').click();
  await e.waitFor();
  await e.locator('[data-action="delete-exam"]').click();
  await sheet(page, 'choice').locator('button', { hasText: 'Nein, behalten' }).click();
  assert.ok(await readStore(page, 'exams', manual.id), 'Nein lässt sie stehen');
  await e.locator('[data-action="delete-exam"]').click();
  await sheet(page, 'choice').locator('button', { hasText: 'Ja, löschen' }).click();
  await waitForStore(page, 'exams', (l) => !l.some((x) => x.id === manual.id));
  await page.waitForSelector(`[data-exam-id="${manual.id}"]`, { state: 'detached' });

  // Importierte Arbeit ergänzen: nur lokal
  const before = await readStore(page, 'exams', EX_MA);
  await card(page, EX_MA).locator('[data-action="edit-exam"]').click();
  await e.waitFor();
  assert.ok(await e.locator('input[type="date"]').isDisabled(), 'Datum aus dem Plan gesperrt');
  assert.match(await e.innerText(), /Die Angaben aus dem Wochenplan bleiben unverändert/);
  await e.locator('input[type="checkbox"]').uncheck();
  await e.locator('input[type="time"]').fill('08:30');
  await e.locator('.onb-add input').fill('Geometrie');
  await e.locator('.onb-add button[type="submit"]').click();
  await shot(page, 'arbeiten-angaben-ergaenzen');
  await e.locator('[data-action="save"]').click();
  const after = (await waitForStore(page, 'exams', (l) => l.find((x) => x.id === EX_MA)?.local?.time === '08:30')).find((x) => x.id === EX_MA);
  assert.deepEqual(
    [after.time, after.topics, after.date, after.title, after.revision],
    [before.time, before.topics, before.date, before.title, before.revision],
    'Import-Inhalt unverändert',
  );
  assert.deepEqual(after.local.topics, ['Geometrie']);
  await page.waitForFunction((id) => /08:30 Uhr \(selbst eingetragen\)/.test(document.querySelector(`[data-exam-id="${id}"]`)?.textContent ?? ''), EX_MA);
  assert.equal(await card(page, EX_MA).locator('[data-action="delete-exam"]').count(), 0);

  // Phase 8: eigenes Thema wieder entfernen; Themen aus dem Plan bleiben fest
  await card(page, EX_MA).locator('[data-action="edit-exam"]').click();
  await e.waitFor();
  for (const planTopic of before.topics) {
    const chip = e.locator('.exam-edit__topic', { hasText: planTopic });
    assert.equal(await chip.locator('button').count(), 0, `Plan-Thema „${planTopic}“ ist nicht entfernbar`);
  }
  await e.getByRole('button', { name: '„Geometrie“ entfernen' }).click();
  await e.locator('[data-action="save"]').click();
  const removed = (await waitForStore(page, 'exams', (l) => l.find((x) => x.id === EX_MA)?.local?.topics?.length === 0)).find((x) => x.id === EX_MA);
  assert.deepEqual([removed.topics, removed.local.time], [before.topics, '08:30'], 'Plan-Themen und eigene Uhrzeit bleiben');
});

// ---------------------------------------------------------------------- (j)
test('Geänderte Arbeit im Wochenplan: Konflikt überschreibt nichts, das Kind entscheidet (j)', async ({ page, context }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  await addFreePackage(page, EX_MA, 'Einmaleins üben', { minutes: 30 });
  const [pkg] = await examPackages(page, EX_MA);
  await openPackage(page, pkg.id);
  await sheet(page, 'exam-package').locator('[data-action="schedule"]').click();
  await waitForStore(page, 'examLearningPackages', (l) => Boolean(l.find((p) => p.id === pkg.id)?.calendarEventId));
  await closeSheet(page, 'exam-package');
  const examBefore = await readStore(page, 'exams', EX_MA);
  const pkgBefore = await readStore(page, 'examLearningPackages', pkg.id);
  const eventsBefore = await examEvents(page);

  await routeData(context, server({ kw50rev: 2, mathTime: '08:00' }));
  await checkForWeeks(page);
  await openTab(page, 'Arbeiten');
  const notice = page.locator(`[data-exam-conflict="${EX_MA}"]`);
  await notice.waitFor();
  const text = await notice.innerText();
  assert.match(text, /Zu dieser Arbeit gibt es eine Änderung/);
  assert.match(text, /Neue Uhrzeit: 08:00 Uhr/);
  assert.match(text, /Deine Lernpakete und deine Planung bleiben/);
  assert.doesNotMatch(text, /Revision|KW\d/);
  await shot(page, 'arbeiten-konflikt');
  assert.deepEqual(await readStore(page, 'exams', EX_MA), examBefore, 'Arbeit unverändert');
  assert.deepEqual(await readStore(page, 'examLearningPackages', pkg.id), pkgBefore, 'Lernpaket unverändert');
  assert.deepEqual(await examEvents(page), eventsBefore, 'Planung unverändert');

  await notice.locator('button', { hasText: 'Meins behalten' }).click();
  await page.waitForSelector(`[data-exam-conflict="${EX_MA}"]`, { state: 'detached' });
  assert.equal((await readStore(page, 'exams', EX_MA)).time, null);
  assert.deepEqual(await examEvents(page), eventsBefore);
  assert.match(await page.locator('[data-notice]').innerText(), /Alles bleibt, wie es ist/);
});

// ---------------------------------------------------------------------- (k) + (l)
test('Rückgängig/Wiederholen mit Lernpaketen; Neuladen behält alles (k, l)', async ({ page }) => {
  await waitForExams(page, 2);
  await openTab(page, 'Arbeiten');
  await addFreePackage(page, EX_MA, 'Einmaleins üben', { minutes: 30 });
  const [pkg] = await examPackages(page, EX_MA);
  await openPackage(page, pkg.id);
  const s = sheet(page, 'exam-package');
  // Woche wählen: die Woche der Arbeit (KW50), Dienstag 15:00
  await s.locator('.exam-weekpick__btn[aria-label="Woche danach"]').click();
  await s.locator('.daypick__btn').nth(1).click();
  await shot(page, 'arbeiten-lernpaket-sheet');
  await s.locator('[data-action="schedule"]').click();
  await waitForStore(page, 'calendarEvents', (l) => l.some((e) => e.packageRef?.id === pkg.id && e.date === '2026-12-08' && e.startTime === '15:00'));
  await closeSheet(page, 'exam-package');
  await page.waitForFunction((id) => /Di 8\. Dez, 15:00/.test(document.querySelector(`[data-exam-id="${id}"]`)?.textContent ?? ''), EX_MA);

  await page.locator('[data-exams] [data-action="undo"]').click();
  await waitForStore(page, 'examLearningPackages', (l) => l.find((p) => p.id === pkg.id)?.calendarEventId === null);
  assert.equal((await examEvents(page)).length, 0, 'Eintrag ist wieder weg');
  await page.waitForFunction(() => /Rückgängig: „Einmaleins üben“ eingeplant/.test(document.querySelector('.toast')?.textContent ?? ''));
  await page.locator('[data-exams] [data-action="redo"]').click();
  await waitForStore(page, 'examLearningPackages', (l) => Boolean(l.find((p) => p.id === pkg.id)?.calendarEventId));
  assert.equal((await examEvents(page)).length, 1);

  // Im Kalender (gemeinsamer Verlauf): Block sichtbar; Rückgängig auch dort
  await openTab(page, 'Woche');
  await nextWeek(page);
  const ev = (await examEvents(page))[0];
  await page.locator(`.cal-block[data-block-id="${ev.id}"]`).waitFor();
  assert.ok(await page.locator('.planner [data-action="undo"]').isEnabled());
  await page.waitForSelector('[data-exam-progress]');
  assert.match(await page.locator('[data-exam-progress]').innerText(), /Für Klassenarbeiten: 0 von 1 Lernpaket geschafft/);

  // Neuladen: alles bleibt
  await page.locator(`.cal-block[data-block-id="${ev.id}"]`).click();
  await sheet(page, 'exam-package').locator('[data-status="angefangen"]').click();
  await waitForStore(page, 'examLearningPackages', (l) => l.find((p) => p.id === pkg.id)?.status === 'angefangen');
  await closeSheet(page, 'exam-package');
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  assert.equal((await examEvents(page)).length, 1);
  const kept = await readStore(page, 'examLearningPackages', pkg.id);
  assert.equal(kept.status, 'angefangen');
  assert.equal(kept.calendarEventId, ev.id);
  await nextWeek(page);
  await page.locator(`.cal-block[data-block-id="${ev.id}"]`).waitFor();
  assert.match((await page.locator(`.cal-block[data-block-id="${ev.id}"]`).getAttribute('aria-label')) ?? '', /angefangen/);
  await openTab(page, 'Arbeiten');
  assert.match(await card(page, EX_MA).innerText(), /Einmaleins üben/);
  assert.match(await card(page, EX_MA).innerText(), /angefangen/);
});

// --------------------------------------------------------------------------
export async function runExamTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  const only = process.env.E2E_GREP ? new RegExp(process.env.E2E_GREP) : null;
  const selected = only ? tests.filter((t) => only.test(t.name)) : tests;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of selected) {
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        const data = 'data' in t.options ? t.options.data : server({ kw50rev: 1 });
        currentViewport = vpName;
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport, { data });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await seed(page, WEEK_SEED);
          await t.fn({ page, cdp, context, viewport: vpName });
          if (shotsDir) await shot(page, `ende-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}`);
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
          const file = path.join(resultsDir, `ex-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${selected.length * 2} Arbeiten-Browser-Tests bestanden.` : `\n${failed} Arbeiten-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
