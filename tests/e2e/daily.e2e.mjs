// Browser-Tests des Tabs „Heute“ (Phase 6, Stufe 2) mit Touch-Emulation (Chromium, CDP).
// Fester Tag: Mittwoch, 2. Dezember 2026, 08:00 Uhr. Wochenplan per Netzwerk-Mocking, Planung
// direkt in IndexedDB – alles Fantasiedaten, keine echten Personen, Schulen oder Plaene.
// Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIEWPORTS, chromium, newTouchPage, readStore, seed, sleep } from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, '../../test-results');
const shotsDir = process.env.E2E_SHOTS ?? null;
const fixture = (name) => JSON.parse(readFileSync(path.resolve(here, '../fixtures', name), 'utf8'));

const T = '2026-11-30T07:00:00.000Z';
const WED = '2026-12-02';
const TUE = '2026-12-01';
const THU = '2026-12-03';
const MA = 'paket:2026-KW49:2026-KW49-MA-01';
const DE = 'paket:2026-KW49:2026-KW49-DE-01';
const MA2 = 'paket:2026-KW49:2026-KW49-MA-02';
const key = (id) => `assignmentPackage:${id}`;

/** KW49: freiwillige Knobelaufgabe mit Abgabe morgen; zwei erfundene Arbeiten am Mittwoch. */
function kw49() {
  const plan = fixture('week-2026-KW49.r1.json');
  const ma2 = plan.tasks.find((t) => t.id === '2026-KW49-MA-02');
  ma2.dueDate = THU;
  plan.exams.push(
    { id: 'EX-2026-12-02-EN', subject: 'Englisch', date: WED, time: '10:00', title: 'Englisch-Test', topics: [], notes: null },
    { id: 'EX-2026-12-02-SU', subject: 'Sachunterricht', date: WED, time: null, title: 'Sachkundetest', topics: [], notes: null },
  );
  return plan;
}

function server() {
  return {
    files: {
      'index.json': { schemaVersion: 1, weeks: [{ weekId: '2026-KW49', file: 'weeks/2026-KW49.json', revision: 1, updatedAt: '2026-11-30T06:00:00Z' }] },
      'weeks/2026-KW49.json': kw49(),
    },
  };
}

const series = (id, title, kind, collisionClass, weekdays, startTime, endTime) => ({
  id,
  schemaVersion: 1,
  createdAt: T,
  updatedAt: T,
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

const event = (id, title, kind, collisionClass, date, startTime, endTime, packageRef = null) => ({
  id,
  schemaVersion: 1,
  createdAt: T,
  updatedAt: T,
  title,
  kind,
  collisionClass,
  date,
  startTime,
  endTime,
  recurringEventId: null,
  packageRef,
  hortContainerId: null,
  notes: null,
});

async function waitForStore(page, store, predicate, timeoutMs = 10000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await readStore(page, store);
    if (predicate(value)) return value;
    if (Date.now() > until) throw new Error(`Zeitüberschreitung beim Warten auf ${store}`);
    await sleep(100);
  }
}

/** Nach dem Import: Schätzungen und Planung (Mathe Mi 14:00 im Hort, Deutsch war Di 15:00). */
async function seedDay(page) {
  const packages = await waitForStore(page, 'assignmentPackages', (list) => list.length >= 3);
  await waitForStore(page, 'exams', (list) => list.length >= 3);
  const byId = new Map(packages.map((p) => [p.id, p]));
  const est = (id, minutes, calendarEventId = null) => ({ ...byId.get(id), plannedMinutes: minutes, estimatedAt: T, calendarEventId, updatedAt: T });
  await seed(page, {
    recurringEvents: [
      series('serie:schule', 'Schule', 'schule', 'exklusiv', [1, 2, 3, 4, 5], '08:00', '13:00'),
      series('serie:hort', 'Hort', 'hort', 'rahmen', [1, 2, 3, 4], '13:00', '16:00'),
    ],
    calendarEvents: [
      event('termin:tanzen', 'Tanzen', 'tanzen', 'exklusiv', WED, '16:30', '17:15'),
      event('paket-ev:ma', 'Mathematik S. 24–27', 'aufgabe', 'aufgabe', WED, '14:00', '14:30', { type: 'assignmentPackage', id: MA }),
      event('paket-ev:de', 'Deutsch S. 18–19', 'aufgabe', 'aufgabe', TUE, '15:00', '15:30', { type: 'assignmentPackage', id: DE }),
    ],
    assignmentPackages: [est(MA, 30, 'paket-ev:ma'), est(DE, 30, 'paket-ev:de'), est(MA2, 15)],
  });
}

let currentViewport = '';
async function shot(page, name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await sleep(400);
  await page.screenshot({ path: path.join(shotsDir, `${currentViewport}-${name}.png`) });
}

async function openToday(page) {
  await page.locator('.tabbar__item', { hasText: 'Heute' }).click();
  await page.waitForSelector('[data-daily][data-status="ready"]');
}

const daily = (page) => page.locator('[data-daily]');
const item = (page, id) => page.locator(`[data-day-item="${id}"]`);
const openCard = (page, id) => page.locator(`[data-open-item="${key(id)}"]`);
const sheet = (page, name) => page.locator(`[data-sheet="${name}"]`);

async function dayChange(page, label) {
  const before = await daily(page).getAttribute('data-date');
  await page.locator('.daily-head__btn', { hasText: label }).click();
  await page.waitForFunction((b) => {
    const el = document.querySelector('[data-daily]');
    return el && (el.getAttribute('data-date') !== b || b === null) && el.getAttribute('data-status') === 'ready';
  }, before);
}

async function eventOf(page, packageId) {
  const events = await readStore(page, 'calendarEvents');
  return events.find((e) => e.packageRef?.id === packageId) ?? null;
}

async function waitForEvent(page, packageId, predicate) {
  const until = Date.now() + 8000;
  for (;;) {
    const e = await eventOf(page, packageId);
    if (predicate(e)) return e;
    if (Date.now() > until) throw new Error(`Eintrag für ${packageId} nicht wie erwartet: ${JSON.stringify(e)}`);
    await sleep(100);
  }
}

async function toggleMath(page) {
  await item(page, key(MA)).locator('.daily-task__check').click();
}

async function reflections(page) {
  return readStore(page, 'dailyReflections');
}

/** Alle Fragen beantworten bzw. ueberspringen, bis die Reflexion zu ist. */
async function stepTo(page, stepId) {
  for (let i = 0; i < 10; i++) {
    const current = await page.locator('[data-daily-reflection]').getAttribute('data-reflection-step');
    if (current === stepId) return;
    await page.locator('.daily-reflect__actions button', { hasText: 'Überspringen' }).click();
    await sleep(60);
  }
  throw new Error(`Frage ${stepId} nicht erreicht`);
}

async function next(page) {
  await page.locator('.daily-reflect__next').click();
  await sleep(60);
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---------------------------------------------------------------------------- Tag anzeigen
test('Tag anzeigen: Zeitleiste mit Hort, Arbeiten ohne erfundene Uhrzeit, Tagwechsel', async ({ page }) => {
  await openToday(page);
  const head = page.locator('.daily-head');
  assert.match(await head.innerText(), /Mittwoch, 2\. Dezember/);
  assert.match(await head.locator('.daily-head__today').innerText(), /Heute/);
  assert.match(await page.locator('[data-greeting]').innerText(), /Hallo/);

  // Hort mit eingerückter Aufgabe, Status als Symbol + Text
  const hort = page.locator('[data-kind="hort"] .daily-hort');
  await hort.waitFor();
  // Phase 8: Ein Hort namens „Hort“ zeigt das Wort nur einmal
  assert.equal((await hort.locator('.daily-hort__head').innerText()).match(/Hort/g)?.length, 1, '„Hort“ steht nur einmal');
  assert.equal(await hort.getAttribute('aria-label'), 'Hort');
  const task = hort.locator(`[data-day-item="${key(MA)}"] .daily-task`);
  assert.match(await task.innerText(), /Mathematik S\. 24–27/);
  assert.match(await task.locator('.daily-task__status').innerText(), /offen/);
  assert.equal(await task.locator('.daily-task__status svg').count(), 1, 'Status hat ein Symbol');

  // Englisch-Test mit Uhrzeit (nur Beginn), Sachkundetest ohne Uhrzeit als Tageshinweis
  const en = item(page, 'arbeit:EX-2026-12-02-EN');
  assert.match(await en.innerText(), /10:00/);
  assert.match(await en.innerText(), /Englisch-Test/);
  const su = page.locator('[data-exam-hint="EX-2026-12-02-SU"]');
  assert.match(await su.innerText(), /Sachkundetest/);
  assert.match(await su.innerText(), /Uhrzeit noch unbekannt/);
  assert.doesNotMatch(await su.innerText(), /\d{1,2}:\d{2}/);

  // Fortschritt als Zahl, kein Prozent
  const prog = page.locator('[data-day-progress]');
  assert.match(await prog.innerText(), /0 von 1 Mathepaket geschafft/);
  assert.match(await prog.innerText(), /Pakete können unterschiedlich groß sein\./);
  assert.doesNotMatch(await daily(page).innerText(), /%/);

  // Keine Einladung vor dem Abhaken; manuell erreichbar
  assert.equal(await page.locator('[data-reflection-invite]').count(), 0);
  await page.locator('[data-action="reflect"]').waitFor();

  // Alle Knöpfe groß genug
  for (const b of await daily(page).locator('button:visible').all()) {
    const box = await b.boundingBox();
    if (box) assert.ok(box.height >= 44, `Knopf „${(await b.innerText()).trim()}“ ist ${box.height}px hoch`);
  }
  await shot(page, 'heute');

  await dayChange(page, 'Gestern');
  assert.match(await page.locator('.daily-head').innerText(), /Dienstag, 1\. Dezember/);
  assert.equal(await page.locator('.daily-head__today').count(), 0);
  await item(page, key(DE)).waitFor();
  assert.equal(await page.locator('[data-open-panel]').count(), 0, 'offene Aufgaben nur bei heute');

  await page.locator('.daily-head__btn--today').click();
  await page.waitForFunction(() => document.querySelector('[data-daily]')?.getAttribute('data-date') === '2026-12-02');
  await dayChange(page, 'Morgen');
  assert.match(await page.locator('.daily-head').innerText(), /Donnerstag, 3\. Dezember/);
});

// ---------------------------------------------------------------------------- Abhaken
test('Abhaken mit Häkchen, Status als Text, zurücknehmen; Einladung erscheint', async ({ page }) => {
  await openToday(page);
  await toggleMath(page);
  await page.waitForFunction((id) => document.querySelector(`[data-day-item="${id}"] .daily-task--geschafft`), key(MA));
  const row = item(page, key(MA)).locator('.daily-task');
  assert.match(await row.locator('.daily-task__status').innerText(), /geschafft/);
  assert.equal(await row.locator('.daily-task__check').getAttribute('aria-pressed'), 'true');
  assert.equal(await row.locator('.hw-check--on').count(), 1);
  const pkg = await readStore(page, 'assignmentPackages', MA);
  assert.equal(pkg.status, 'geschafft');
  assert.match(await page.locator('[data-day-progress]').innerText(), /1 von 1 Mathepaket geschafft/);
  await page.locator('[data-reflection-invite]').waitFor();
  await shot(page, 'abgehakt');

  const anim = await row.locator('.hw-check--on path').evaluate((el) => getComputedStyle(el).animationName);
  assert.notEqual(anim, 'none', 'kurze Häkchen-Animation');

  await toggleMath(page);
  await page.waitForFunction((id) => document.querySelector(`[data-day-item="${id}"] .daily-task--offen`), key(MA));
  assert.equal((await readStore(page, 'assignmentPackages', MA)).status, 'offen');

  // prefers-reduced-motion: das Häkchen erscheint sofort, ohne Bewegung
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toggleMath(page);
  await page.waitForFunction((id) => document.querySelector(`[data-day-item="${id}"] .daily-task--geschafft`), key(MA));
  const still = await row.locator('.hw-check--on path').evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(still, 'none');
});

test('Bearbeiten öffnet das vorhandene Paket-Sheet', async ({ page }) => {
  await openToday(page);
  await item(page, key(MA)).locator('.daily-task__btn', { hasText: 'Bearbeiten' }).click();
  const s = sheet(page, 'package');
  await s.waitFor();
  assert.match(await s.innerText(), /Eingeplant: Mittwoch · 14:00 – 14:30/);
  await s.locator('[data-action="done"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="package"]'));
  await item(page, key(MA)).locator('.daily-task__btn', { hasText: 'Verschieben' }).click();
  await sheet(page, 'package').waitFor();
  assert.match(await sheet(page, 'package').innerText(), /Wähle einen anderen Tag oder eine neue Uhrzeit/);
});

// ---------------------------------------------------------------------------- offene Aufgaben
test('Offene Aufgabe: neue Zeit wählen, mit Rückgängig', async ({ page }) => {
  await openToday(page);
  const card = openCard(page, DE);
  await card.waitFor();
  assert.match(await card.innerText(), /War eingeplant: Di 1\. Dez, 15:00 Uhr/);
  assert.match(await card.innerText(), /Wann möchtest du sie machen\?/);
  assert.equal(await card.locator('[data-open-action]').count(), 3);
  // Freiwillige, nicht eingeplante Aufgabe: getrennt, nur zwei Wege
  const opt = openCard(page, MA2);
  assert.ok(opt);
  assert.match((await opt.getAttribute('class')) ?? '', /daily-open--quiet/);
  assert.equal(await opt.locator('[data-open-action]').count(), 2);
  assert.match(await opt.innerText(), /Abgabe am Do 3\. Dez/);
  await shot(page, 'offen');

  await card.locator('[data-open-action="new-time"]').click();
  const s = sheet(page, 'reschedule');
  await s.waitFor();
  assert.equal(await s.locator(`[data-date="${WED}"]`).getAttribute('aria-pressed'), 'true');
  assert.equal(await s.locator('[data-select="beginn"]').inputValue(), String(15 * 60));
  await shot(page, 'neue-zeit');
  await s.locator('[data-action="reschedule"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="reschedule"]'));
  const moved = await waitForEvent(page, DE, (e) => e?.date === WED);
  assert.equal(moved.startTime, '15:00');
  await item(page, key(DE)).waitFor();
  assert.equal(await openCard(page, DE).count(), 0);

  await page.locator('[data-action="toast-undo"]').click();
  await waitForEvent(page, DE, (e) => e?.date === TUE && e.startTime === '15:00');
  await openCard(page, DE).waitFor();
});

test('Offene Aufgabe: auf einen anderen Tag legen', async ({ page }) => {
  await openToday(page);
  await openCard(page, DE).locator('[data-open-action="other-day"]').click();
  const s = sheet(page, 'reschedule');
  await s.waitFor();
  assert.equal(await s.locator(`[data-date="${THU}"]`).getAttribute('aria-pressed'), 'true');
  await s.locator('[data-action="reschedule"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="reschedule"]'));
  await waitForEvent(page, DE, (e) => e?.date === THU);
  assert.equal(await openCard(page, DE).count(), 0);
  await dayChange(page, 'Morgen');
  await item(page, key(DE)).waitFor();

  // Freiwillige, nicht eingeplante Aufgabe ebenfalls (wird eingeplant)
  await page.locator('.daily-head__btn--today').click();
  await page.waitForFunction(() => document.querySelector('[data-daily]')?.getAttribute('data-date') === '2026-12-02');
  await openCard(page, MA2).locator('[data-open-action="other-day"]').click();
  const s2 = sheet(page, 'reschedule');
  // 15:00 ist am Donnerstag schon belegt (Deutsch): die Kollisionsregel meldet es freundlich.
  await s2.locator('[data-action="reschedule"]').click();
  await page.waitForFunction(() => /schon/.test(document.querySelector('[data-sheet="reschedule"] .sheet__message')?.textContent ?? ''));
  await s2.locator('[data-step="beginn-plus"]').click();
  await s2.locator('[data-step="beginn-plus"]').click();
  await s2.locator('[data-action="reschedule"]').click();
  const ev = await waitForEvent(page, MA2, (e) => e?.date === THU);
  assert.equal(ev.startTime, '15:30');
});

test('Offene Aufgabe: zurück zu „Noch einzuplanen“, Rückgängig über die Werkzeugleiste', async ({ page }) => {
  await openToday(page);
  await openCard(page, DE).locator('[data-open-action="back"]').click();
  await waitForEvent(page, DE, (e) => e === null);
  const pkg = await readStore(page, 'assignmentPackages', DE);
  assert.equal(pkg.calendarEventId, null);
  assert.equal(pkg.status, 'offen', 'Status bleibt');
  await page.waitForFunction(() => document.querySelector('[data-toast]')?.textContent?.includes('Noch einzuplanen'));
  await page.locator('.daily-screen__tools [data-action="undo"]').click();
  await waitForEvent(page, DE, (e) => e?.date === TUE);
});

// ---------------------------------------------------------------------------- Reflexion
test('Reflexion komplett: jede Antwort sofort gespeichert, Zusammenfassung mit Bearbeiten', async ({ page }) => {
  await openToday(page);
  await toggleMath(page);
  const invite = page.locator('[data-reflection-invite]');
  await invite.waitFor();
  await shot(page, 'einladung');
  await invite.locator('button', { hasText: 'Ja, gern' }).click();
  const flow = page.locator('[data-daily-reflection]');
  await flow.waitFor();
  assert.match(await flow.innerText(), /Frage 1 von/);

  await flow.locator('.onb-smiley', { hasText: 'Zufrieden' }).click();
  await waitForStore(page, 'dailyReflections', (l) => l.length === 1 && l[0].satisfaction === 5);
  await shot(page, 'reflexion');
  await next(page);
  await flow.locator('.exam-choice', { hasText: 'Mittel' }).click();
  await next(page);
  await flow.locator('.exam-choice', { hasText: 'Teilweise' }).click();
  await next(page);
  await flow.locator('.exam-choice', { hasText: 'Ein bisschen' }).click();
  assert.match(await flow.innerText(), /Nachfragen gehört zum Lernen dazu/);
  await next(page);
  await flow.locator('.exam-choice', { hasText: 'Eine Pause' }).click();
  await flow.locator('.exam-choice', { hasText: 'Ruhe' }).click();
  await next(page);
  if ((await flow.getAttribute('data-reflection-step')) === 'location') {
    await flow.locator('.exam-choice', { hasText: 'Im Hort' }).click();
    await next(page);
  }
  assert.equal(await flow.getAttribute('data-reflection-step'), 'workedMinutes');
  await flow.locator('.daily-work__step', { hasText: '+15' }).click();
  await flow.locator('.daily-work__step', { hasText: '+15' }).click();
  await flow.locator('.daily-work__step', { hasText: '+5' }).click();
  await waitForStore(page, 'dailyReflections', (l) => l[0]?.workedMinutes === 35);
  await shot(page, 'arbeitszeit');
  await next(page);
  await flow.locator('.exam-choice', { hasText: 'Alles genauso' }).click();
  await next(page); // Fertig

  const summary = page.locator('[data-reflection-summary]');
  await summary.waitFor();
  const text = await summary.innerText();
  assert.match(text, /Zufrieden/);
  assert.match(text, /Eine Pause, Ruhe/);
  assert.match(text, /ungefähr 35 Min/);
  assert.match(text, /Geplant: 30 Min/);
  assert.match(text, /Gearbeitet: ungefähr 35 Min/);
  assert.equal(await page.locator('[data-reflection-invite]').count(), 0);
  await shot(page, 'zusammenfassung');

  const [r] = await reflections(page);
  assert.equal(r.id, `tagesreflexion:${WED}`);
  assert.equal(r.difficulty, 'mittel');
  assert.equal(r.planWorked, 'teilweise');
  assert.equal(r.helpNeeded, 'etwas');
  assert.deepEqual(r.helpedOptions, ['pause', 'ruhe']);
  assert.equal(r.tomorrowDifferent, 'genauso');
  // Antworten steuern nichts: Paket unverändert geschafft, Eintrag bleibt
  assert.equal((await readStore(page, 'assignmentPackages', MA)).status, 'geschafft');

  await summary.locator('.daily-summary__edit').click();
  await flow.waitFor();
  assert.equal(await flow.locator('.onb-smiley input:checked').count(), 1);
  await flow.locator('[data-action="reflection-later"]').click();
  await summary.waitFor();
});

test('Reflexion überspringen speichert nichts; auch für einen vergangenen Tag erreichbar', async ({ page }) => {
  await openToday(page);
  await page.locator('[data-action="reflect"]').click();
  const flow = page.locator('[data-daily-reflection]');
  await flow.waitFor();
  for (let i = 0; i < 10 && (await flow.count()); i++) {
    await page.locator('.daily-reflect__actions button', { hasText: 'Überspringen' }).click();
    await sleep(60);
  }
  await page.waitForFunction(() => document.querySelector('[data-toast]')?.textContent?.includes('übersprungen'));
  assert.deepEqual(await reflections(page), []);
  await page.locator('[data-action="reflect"]').waitFor();

  await dayChange(page, 'Gestern');
  await page.locator('[data-action="reflect"]').click();
  await page.locator('[data-daily-reflection] .onb-smiley', { hasText: 'Es ging' }).click();
  const list = await waitForStore(page, 'dailyReflections', (l) => l.length === 1);
  assert.equal(list[0].date, TUE);
  assert.equal(list[0].satisfaction, 3);

  // Kein Rückblick für morgen
  await page.locator('[data-action="reflection-later"]').click();
  await page.locator('.daily-head__btn--today').click();
  await page.waitForFunction(() => document.querySelector('[data-daily]')?.getAttribute('data-date') === '2026-12-02');
  await dayChange(page, 'Morgen');
  assert.equal(await page.locator('[data-action="reflect"]').count(), 0);
});

test('„Nicht jetzt“ wird gespeichert und bleibt nach dem Neuladen', async ({ page }) => {
  await openToday(page);
  await toggleMath(page);
  const invite = page.locator('[data-reflection-invite]');
  await invite.waitFor();
  await invite.locator('button', { hasText: 'Nicht jetzt' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-reflection-invite]'));
  const settings = await waitForStore(page, 'settings', (l) => l.some((s) => s.dailyReflectionDismissedOn === WED));
  assert.ok(settings);
  assert.deepEqual(await reflections(page), [], 'keine leere Reflexion');
  await page.locator('[data-action="reflect"]').waitFor();
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await openToday(page);
  assert.equal(await page.locator('[data-reflection-invite]').count(), 0);
  await page.locator('[data-action="reflect"]').waitFor();
});

test('Arbeitszeit „Weiß ich nicht“ speichert keine Zahl', async ({ page }) => {
  await openToday(page);
  await page.locator('[data-action="reflect"]').click();
  const flow = page.locator('[data-daily-reflection]');
  await flow.locator('.onb-smiley', { hasText: 'Zufrieden' }).click();
  await stepTo(page, 'workedMinutes');
  await flow.locator('.daily-work__step', { hasText: '+15' }).click();
  await waitForStore(page, 'dailyReflections', (l) => l[0]?.workedMinutes === 15);
  const unknown = flow.locator('.daily-work__unknown');
  await unknown.click();
  assert.equal(await unknown.getAttribute('aria-pressed'), 'true');
  assert.equal(await flow.locator('.daily-work__input').inputValue(), '');
  await waitForStore(page, 'dailyReflections', (l) => l[0]?.workedMinutes === null);
  await shot(page, 'weiss-nicht');
  await stepTo(page, 'tomorrowDifferent');
  await next(page);
  const summary = page.locator('[data-reflection-summary]');
  await summary.waitFor();
  assert.doesNotMatch(await summary.innerText(), /Min/);
  assert.equal((await reflections(page))[0].satisfaction, 5);
});

test('Wochenende: leerer Tag mit freundlichem Text', async ({ page }) => {
  await openToday(page);
  for (let i = 0; i < 3; i++) await dayChange(page, 'Morgen');
  assert.match(await page.locator('.daily-head').innerText(), /Samstag, 5\. Dezember/);
  const text = await page.locator('[data-timeline]').innerText();
  assert.match(text, /Wochenende\. Für diesen Tag ist nichts eingeplant\./);
  assert.equal(await page.locator('[data-day-progress]').count(), 0);
  assert.equal(await page.locator('[data-open-panel]').count(), 0);
  await shot(page, 'wochenende');
});

// --------------------------------------------------------------------------
export async function runDailyTests(baseUrl) {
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
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport, { data: server() });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await seedDay(page);
          await t.fn({ page, cdp, context, viewport: vpName });
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
          const file = path.join(resultsDir, `daily-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${selected.length * 2} Heute-Browser-Tests bestanden.` : `\n${failed} Heute-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
