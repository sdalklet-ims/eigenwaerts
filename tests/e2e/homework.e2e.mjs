// Browser-Tests des Aufgabenbereichs (Phase 3) mit Touch-Emulation (Chromium, CDP).
// Wochenplaene kommen per Netzwerk-Mocking (page.route) – alles Fantasiedaten.
// Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari.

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
  tap,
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
const MA = 'paket:2026-KW49:2026-KW49-MA-01';
const DE = 'paket:2026-KW49:2026-KW49-DE-01';
const MA2 = 'paket:2026-KW49:2026-KW49-MA-02';
const MA_TASK = '2026-KW49:2026-KW49-MA-01';

/** Fantasie-Server: Index + Wochen in den angegebenen Revisionen. */
function server({ kw49 = 1, kw50 = false } = {}) {
  const weeks = [];
  const files = {};
  if (kw49) {
    const file = fixture(`week-2026-KW49.r${kw49}.json`);
    weeks.push({ weekId: '2026-KW49', file: 'weeks/2026-KW49.json', revision: kw49, updatedAt: `2026-12-0${kw49}T08:00:00Z` });
    files['weeks/2026-KW49.json'] = file;
  }
  if (kw50) {
    weeks.push({ weekId: '2026-KW50', file: 'weeks/2026-KW50.json', revision: 1, updatedAt: '2026-12-01T08:00:00Z' });
    files['weeks/2026-KW50.json'] = fixture('week-2026-KW50.r1.json');
  }
  files['index.json'] = { schemaVersion: 1, weeks };
  return { files };
}

async function shot(page, name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await page.screenshot({ path: path.join(shotsDir, `${name}.png`) });
}

async function openTab(page, name) {
  await page.locator('.tabbar__item', { hasText: name }).click();
  if (name === 'Aufgaben') await page.waitForSelector('.hw-screen[data-status="ready"]');
  else await page.waitForSelector('.planner__grid[data-status="ready"]');
}

/** Wartet, bis die stille Pruefung beim Start die Woche importiert hat. */
async function waitForImport(page, count = 3) {
  await page.waitForFunction(
    async (n) => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open('eigenwaerts');
        r.onsuccess = () => resolve(r.result);
      });
      const c = await new Promise((resolve) => {
        const q = db.transaction('assignmentPackages').objectStore('assignmentPackages').count();
        q.onsuccess = () => resolve(q.result);
      });
      db.close();
      return c >= n;
    },
    count,
    { timeout: 8000 },
  );
}

async function packages(page) {
  return readStore(page, 'assignmentPackages');
}

async function packageEvents(page) {
  return (await readStore(page, 'calendarEvents')).filter((e) => e.packageRef);
}

async function pointAt(page, dayIndex, minute) {
  const rect = await page.locator(`[data-day-body][data-day-index="${dayIndex}"]`).boundingBox();
  return { x: rect.x + rect.width * 0.6, y: rect.y + ((minute - DAY_START) / 60) * PX_PER_HOUR };
}

/** Zeigt ab etwa 13:30 an, damit 15:00 bis 16:30 mittig liegt (kein Rand-Scrollen beim Ziehen). */
async function scrollToAfternoon(page) {
  await page.locator('.cal__scroll').evaluate((el) => (el.scrollTop = 6.5 * 80));
  await sleep(100);
}

/** Paket-Sheet im aktuellen Tab: Zeit schaetzen. */
async function estimate(page, minutes) {
  const sheet = page.locator('[data-sheet="package"]');
  await sheet.locator('.hw-time__chip', { hasText: `${minutes} Min` }).first().click();
  await page.waitForFunction((m) => document.querySelector('[data-sheet="package"] .hw-time__chip--selected')?.textContent?.includes(`${m} Min`), minutes);
}

async function closeSheet(page) {
  await page.locator('[data-sheet="package"] [data-action="done"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet="package"]'));
}

/** Paket aus der Leiste per Touch (langes Druecken) an eine Stelle ziehen; liefert das Label waehrend des Ziehens. */
async function dragFromPanel(page, cdp, packageId, target) {
  const item = page.locator(`[data-package-drag="${packageId}"]`);
  await item.scrollIntoViewIfNeeded();
  const from = await centerOf(item);
  await touchDown(cdp, from);
  await sleep(HOLD_MS);
  await touchMoveTo(cdp, from, target, 14);
  await sleep(60);
  const label = (await page.locator('[data-drag-label]').count()) ? await page.locator('[data-drag-label]').innerText() : '';
  await touchUp(cdp);
  return label;
}

const tests = [];
const test = (name, fn, options = {}) => tests.push({ name, fn, options });

// ---------------------------------------------------------------------- (a)
test(
  'Update-Prüfung: neue Woche importieren, kein Duplikat, offline freundlich (a)',
  async ({ page, context }) => {
    await openTab(page, 'Aufgaben');
    assert.match(await page.locator('.hw-empty').innerText(), /Gerade keine Aufgaben/);
    await routeData(context, server({ kw49: 1 }));
    await page.locator('[data-action="check"]').click();
    await page.waitForFunction(() => /Eine neue Woche ist da/.test(document.querySelector('[data-notice]')?.textContent ?? ''));
    await page.waitForSelector('.hw-subject');
    assert.equal(await page.locator('.hw-package').count(), 3);
    assert.equal((await readStore(page, 'assignments')).length, 3);
    assert.equal((await packages(page)).length, 3);
    assert.equal((await readStore(page, 'subjects')).length, 2, 'Fächer angelegt (Deutsch, Mathematik)');

    await page.locator('[data-action="check"]').click();
    await page.waitForFunction(() => /Alles ist auf dem neuesten Stand/.test(document.querySelector('[data-notice]')?.textContent ?? ''));
    assert.equal((await readStore(page, 'assignments')).length, 3, 'keine doppelten Aufgaben');
    assert.equal((await packages(page)).length, 3, 'keine doppelten Pakete');
    assert.equal((await readStore(page, 'weekSnapshots')).length, 1);

    await routeData(context, { offline: true });
    await page.locator('[data-action="check"]').click();
    await page.waitForFunction(() => /Gerade kein Internet/.test(document.querySelector('[data-notice]')?.textContent ?? ''));
    assert.equal(await page.locator('[role="alert"]').count(), 0, 'kein Fehlerdialog');
    assert.equal(await page.locator('.hw-package').count(), 3, 'bisherige Woche bleibt');
    await shot(page, 'aufgaben-update');
  },
  { data: null },
);

test(
  'Beim Start wird still im Hintergrund nach neuen Wochen geschaut',
  async ({ page }) => {
    await waitForImport(page);
    assert.equal(await page.locator('[role="alert"]').count(), 0);
    await page.waitForSelector('[data-unplanned]');
    assert.equal(await page.locator('[data-package-drag]').count(), 3, 'Leiste „Noch einzuplanen“ zeigt die Pakete');
    await shot(page, 'woche-leiste');
  },
  { data: server({ kw49: 1 }) },
);

// ---------------------------------------------------------------------- (b)
test('Schere: Seiten 24–27 per Tippen zerlegen, kein Verlust, Rückgängig (b)', async ({ page, cdp }) => {
  await waitForImport(page);
  await openTab(page, 'Aufgaben');
  const card = page.locator('.hw-task', { hasText: 'Seiten 24 bis 27' });
  await card.locator('.hw-task__split').scrollIntoViewIfNeeded();
  await tap(cdp, await centerOf(card.locator('.hw-task__split')));
  await card.locator('.page-strip').waitFor();
  for (const after of [24, 25, 26]) {
    const zone = card.locator(`.page-strip__zone[data-after="${after}"]`);
    await zone.scrollIntoViewIfNeeded();
    await sleep(50);
    await tap(cdp, await centerOf(zone));
    await page.waitForFunction(
      ({ n }) => document.querySelectorAll('.hw-task .page-strip__zone--cut').length === n,
      { n: [24, 25, 26].indexOf(after) + 1 },
    );
  }
  await shot(page, 'aufgaben-schere');
  const own = (await packages(page)).filter((p) => p.assignmentId === MA_TASK).sort((a, b) => a.order - b.order);
  assert.deepEqual(own.map((p) => p.pages), [[24], [25], [26], [27]]);
  assert.deepEqual(own.flatMap((p) => p.pages).sort(), [24, 25, 26, 27], 'jede Seite genau einmal');
  assert.equal(await card.locator('.hw-package').count(), 4);

  for (let i = 0; i < 3; i++) {
    await page.locator('.hw-screen [data-action="undo"]').click();
    await page.waitForFunction((n) => document.querySelectorAll('.hw-task .page-strip__zone--cut').length === n, 2 - i);
  }
  const back = (await packages(page)).filter((p) => p.assignmentId === MA_TASK);
  assert.equal(back.length, 1);
  assert.deepEqual(back[0].pages, [24, 25, 26, 27]);
  assert.equal(back[0].id, MA, 'das ursprüngliche Paket bleibt');
});

// ---------------------------------------------------------------------- (c)
test('Paket per Long-Press aus der Leiste in den Kalender ziehen (c)', async ({ page, cdp }) => {
  await waitForImport(page);
  await page.waitForSelector(`[data-package-drag="${MA}"]`);
  // Ohne Schätzung: freundlicher Hinweis statt Platzierung.
  await scrollToAfternoon(page);
  let label = await dragFromPanel(page, cdp, MA, await pointAt(page, 2, 15 * 60 + 10));
  assert.equal(label, '', 'ohne Schätzung startet kein Ziehen');
  await page.waitForSelector('.toast');
  assert.match(await page.locator('.toast').innerText(), /Schätz zuerst/);
  assert.equal((await packageEvents(page)).length, 0);

  // Schätzen per Antippen in der Leiste (Tippen-Alternative öffnet das Sheet).
  await page.locator(`[data-package-drag="${MA}"]`).click();
  await estimate(page, 30);
  await closeSheet(page);
  await page.locator(`[data-package-drag="${DE}"]`).click();
  await estimate(page, 30);
  await closeSheet(page);

  // In den Hort (Mi 15:10 → Raster 15:00–15:30).
  await scrollToAfternoon(page);
  label = await dragFromPanel(page, cdp, MA, await pointAt(page, 2, 15 * 60 + 10));
  assert.match(label, /15:00 – 15:30[\s\S]*Passt/);
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  await page.waitForSelector('.cal-block[data-package-id]');
  const [ev] = await packageEvents(page);
  assert.ok(ev, 'Eintrag angelegt');
  assert.equal(ev.date, '2026-12-02');
  assert.equal(ev.startTime, '15:00');
  assert.equal(ev.endTime, '15:30');
  assert.equal(ev.hortContainerId, 'serie:hort@2026-12-02');
  assert.equal(ev.packageRef.id, MA);
  assert.equal((await readStore(page, 'assignmentPackages', MA)).calendarEventId, ev.id);
  const blk = page.locator(`.cal-block[data-package-id="${MA}"]`);
  assert.ok(await blk.evaluate((el) => el.classList.contains('cal-block--nested')), 'im Hort eingerückt');
  assert.match(await blk.getAttribute('aria-label'), /Mathematik S\. 24–27.*offen.*im Hort/);
  assert.equal(await page.locator(`[data-package-drag="${MA}"]`).count(), 0, 'nicht mehr in der Leiste');
  await shot(page, 'woche-paket-im-hort');

  // In einen Schultermin: abgelehnt, nichts gespeichert.
  await page.locator('.cal__scroll').evaluate((el) => (el.scrollTop = 2 * 80));
  label = await dragFromPanel(page, cdp, DE, await pointAt(page, 1, 10 * 60 + 10));
  assert.match(label, /Hier geht es nicht/);
  await page.waitForFunction(() => /Schule/.test(document.querySelector('.toast')?.textContent ?? ''));
  assert.equal((await packageEvents(page)).length, 1);
  assert.equal(await page.locator(`[data-package-drag="${DE}"]`).count(), 1, 'bleibt in der Leiste');

  // Zweimal einplanen unmöglich: das eingeplante Paket wird nur verschoben.
  await scrollToAfternoon(page);
  await sleep(700); // Klick direkt nach einer Geste wird bewusst verschluckt
  await blk.click();
  const sheet = page.locator('[data-sheet="package"]');
  await sheet.waitFor();
  assert.equal(await sheet.locator('[data-action="schedule"]').count(), 0, 'kein zweites „In den Kalender“');
  await sheet.locator('.daypick__btn', { hasText: 'Do' }).click();
  await page.waitForFunction(() => /Donnerstag/.test(document.querySelector('[data-sheet="package"] [data-summary]')?.textContent ?? ''));
  const after = await packageEvents(page);
  assert.equal(after.length, 1, 'weiterhin genau ein Eintrag');
  assert.equal(after[0].id, ev.id);
  assert.equal(after[0].date, '2026-12-03');
  await closeSheet(page);
  // Keine Griffe an Paket-Blöcken (Dauer = Schätzung).
  const b2 = page.locator(`.cal-block[data-package-id="${MA}"]`);
  const c = await centerOf(b2);
  await touchDown(cdp, c);
  await sleep(HOLD_MS);
  await touchUp(cdp);
  await sleep(200);
  assert.equal(await page.locator(`[data-resize-handle][data-block-id="${ev.id}"]`).count(), 0, 'keine Größen-Griffe');
});

test('Paket-Block per Ziehen verschieben, Rückgängig gleicht Paket ab', async ({ page, cdp }) => {
  await waitForImport(page);
  await page.locator(`[data-package-drag="${MA}"]`).click();
  await estimate(page, 30);
  await page.locator('[data-sheet="package"] [data-action="schedule"]').click();
  await page.waitForFunction(() => /Eingeplant/.test(document.querySelector('[data-sheet="package"] [data-summary]')?.textContent ?? ''));
  await closeSheet(page);
  const [ev] = await packageEvents(page);
  assert.equal(ev.startTime, '15:00');
  assert.equal(ev.date, '2026-12-02');
  await scrollToAfternoon(page);
  const blk = page.locator(`.cal-block[data-package-id="${MA}"]`);
  const from = await centerOf(blk);
  await touchDown(cdp, from);
  await sleep(HOLD_MS);
  await touchMoveTo(cdp, from, { x: from.x, y: from.y + 80 }, 10); // +60 Min
  assert.match(await page.locator('[data-drag-label]').innerText(), /16:00 – 16:30/);
  await touchUp(cdp);
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  assert.equal((await packageEvents(page))[0].startTime, '16:00');
  // Rückgängig (Verschieben), Rückgängig (Einplanen) → Paket wieder „Noch einzuplanen“.
  await page.locator('.planner [data-action="undo"]').click();
  await page.waitForFunction(async () => document.querySelector('.toast')?.textContent?.includes('verschoben'));
  assert.equal((await packageEvents(page))[0].startTime, '15:00');
  await page.locator('.planner [data-action="undo"]').click();
  await page.waitForSelector(`[data-package-drag="${MA}"]`);
  assert.equal((await packageEvents(page)).length, 0);
  assert.equal((await readStore(page, 'assignmentPackages', MA)).calendarEventId, null);
  await page.locator('.planner [data-action="redo"]').click();
  await page.waitForSelector(`.cal-block[data-package-id="${MA}"]`);
  assert.equal((await readStore(page, 'assignmentPackages', MA)).calendarEventId, (await packageEvents(page))[0].id);
});

test('Hort verkürzen gilt auch für Paket-Blöcke: nichts wird verschoben, freundliche Rückfrage', async ({ page, cdp }) => {
  await waitForImport(page);
  await page.locator(`[data-package-drag="${MA}"]`).click();
  await estimate(page, 30);
  await page.locator('[data-sheet="package"] [data-action="schedule"]').click(); // Mi 15:00 im Hort
  await page.waitForFunction(() => /Eingeplant/.test(document.querySelector('[data-sheet="package"] [data-summary]')?.textContent ?? ''));
  await closeSheet(page);
  const [before] = await packageEvents(page);
  await scrollToAfternoon(page);
  await sleep(700);
  const hort = page.locator('.cal-block[data-block-id="serie:hort@2026-12-02"]');
  const hb = await hort.boundingBox();
  await touchDown(cdp, { x: hb.x + 14, y: hb.y + hb.height - 30 });
  await sleep(HOLD_MS);
  await touchUp(cdp);
  const grip = await centerOf(page.locator('[data-resize-handle="end"][data-block-id="serie:hort@2026-12-02"] .cal-handle__grip'));
  await touchDown(cdp, grip);
  await touchMoveTo(cdp, grip, { x: grip.x, y: grip.y - 160 }, 12); // 16:00 → 14:00
  await touchUp(cdp);
  await page.getByRole('button', { name: 'Nur diesen Termin' }).click();
  let sawPackage = false;
  for (let i = 0; i < 3; i++) {
    const open = await page.waitForSelector('[data-sheet="entry"], [data-sheet="package"]', { timeout: 3000 }).catch(() => null);
    if (!open) break;
    const kind = await open.getAttribute('data-sheet');
    if (kind === 'package') {
      sawPackage = true;
      assert.match(await page.locator('[data-sheet="package"] .sheet__intro').innerText(), /früher aus dem Hort/);
      assert.deepEqual(
        [(await packageEvents(page))[0].date, (await packageEvents(page))[0].startTime, (await packageEvents(page))[0].endTime],
        [before.date, before.startTime, before.endTime],
        'Paket-Eintrag bleibt, wo er ist',
      );
    }
    await page.locator(`[data-sheet="${kind}"]`).getByRole('button', { name: /Passt so/ }).click();
    await page.waitForFunction((k) => !document.querySelector(`[data-sheet="${k}"]`), kind);
    await sleep(150);
  }
  assert.ok(sawPackage, 'Rückfrage zum Paket erschienen');
  assert.equal((await readStore(page, 'assignmentPackages', MA)).calendarEventId, before.id);
});

// ---------------------------------------------------------------------- (d)
test('Status abhaken, Pflicht- und freiwillig-Zählung getrennt (d)', async ({ page }) => {
  await waitForImport(page);
  await openTab(page, 'Aufgaben');
  const progress = page.locator('.hw-screen__progress');
  assert.match(await progress.innerText(), /Noch 2 Pflichtaufgaben offen/);
  assert.match(await progress.innerText(), /0 von 1 freiwilligen Paket geschafft/);

  await page.locator(`.hw-package[data-package-id="${MA}"]`).click();
  await page.locator('[data-sheet="package"] [data-status="geschafft"]').click();
  await page.waitForSelector('[data-sheet="package"] .hw-check--on');
  await closeSheet(page);
  assert.equal((await readStore(page, 'assignmentPackages', MA)).status, 'geschafft');
  await page.waitForFunction(() => /Noch 1 Pflichtaufgabe offen/.test(document.querySelector('.hw-screen__progress')?.textContent ?? ''));
  assert.match(await page.locator(`.hw-package[data-package-id="${MA}"]`).innerText(), /geschafft/);

  // Freiwilliges Paket zählt getrennt und ändert die Pflichtzeile nicht.
  await page.locator(`.hw-package[data-package-id="${MA2}"]`).click();
  await page.locator('[data-sheet="package"] [data-status="geschafft"]').click();
  await closeSheet(page);
  await page.waitForFunction(() => /1 von 1 freiwilligen Paket geschafft/.test(document.querySelector('.hw-screen__progress')?.textContent ?? ''));
  assert.match(await progress.innerText(), /Noch 1 Pflichtaufgabe offen/);
  assert.doesNotMatch(await page.locator('.hw-screen').innerText(), /%/, 'kein Prozent');

  await page.locator(`.hw-package[data-package-id="${DE}"]`).click();
  await page.locator('[data-sheet="package"] [data-status="angefangen"]').click();
  await closeSheet(page);
  await page.locator(`.hw-package[data-package-id="${DE}"]`).click();
  await page.locator('[data-sheet="package"] [data-status="geschafft"]').click();
  await closeSheet(page);
  await page.waitForFunction(() => /Alle Pflichtaufgaben dieser Woche bearbeitet/.test(document.querySelector('.hw-screen__progress')?.textContent ?? ''));
  await shot(page, 'aufgaben-status');
  // Wochenansicht: dezente Fortschrittszeile.
  await openTab(page, 'Woche');
  assert.match(await page.locator('[data-progress]').innerText(), /Alle Pflichtaufgaben dieser Woche bearbeitet/);
});

// ---------------------------------------------------------------------- (e)
test('Neuladen behält Pakete, Planung und Status (e)', async ({ page }) => {
  await waitForImport(page);
  await openTab(page, 'Aufgaben');
  const card = page.locator('.hw-task', { hasText: 'Seiten 24 bis 27' });
  await card.locator('.hw-task__split').click();
  await card.locator('.page-strip__zone[data-after="25"]').click();
  await page.waitForSelector('.page-strip__zone--cut');
  const front = MA;
  await page.locator(`.hw-package[data-package-id="${front}"]`).click();
  await estimate(page, 30);
  await page.locator('[data-sheet="package"] .daypick__btn', { hasText: 'Do' }).click();
  await page.locator('[data-sheet="package"] [data-action="schedule"]').click();
  await page.waitForFunction(() => /Eingeplant/.test(document.querySelector('[data-sheet="package"] [data-summary]')?.textContent ?? ''));
  await page.locator('[data-sheet="package"] [data-status="angefangen"]').click();
  await closeSheet(page);
  const before = await packages(page);
  const eventsBefore = await packageEvents(page);

  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  await page.waitForSelector(`.cal-block[data-package-id="${front}"]`);
  const blk = page.locator(`.cal-block[data-package-id="${front}"]`);
  assert.equal(await blk.getAttribute('data-status'), 'angefangen');
  assert.match(await blk.getAttribute('aria-label'), /S\. 24–25.*Donnerstag 15:00 bis 15:30.*angefangen/);
  const after = await packages(page);
  assert.deepEqual(after.map((p) => [p.id, p.pages, p.status, p.calendarEventId]).sort(), before.map((p) => [p.id, p.pages, p.status, p.calendarEventId]).sort());
  assert.deepEqual(await packageEvents(page), eventsBefore);
  await openTab(page, 'Aufgaben');
  assert.equal(await page.locator('.hw-task', { hasText: 'Seiten 24 bis 27' }).locator('.hw-package').count(), 2);
  assert.match(await page.locator(`.hw-package[data-package-id="${front}"]`).innerText(), /Eingeplant: Do 15:00/);
});

// ---------------------------------------------------------------------- (f)
test(
  'Eigene Aufgabe und lokaler JSON-Import (f)',
  async ({ page }) => {
    await openTab(page, 'Aufgaben');
    await page.locator('[data-action="manual"]').click();
    const sheet = page.locator('[data-sheet="manual"]');
    await sheet.locator('input[name="subject"]').fill('Kunst');
    await sheet.locator('textarea[name="description"]').fill('Bild zum Winter malen');
    await sheet.locator('input[name="pages"]').fill('3-x');
    await sheet.locator('[data-action="save-manual"]').click();
    await sheet.locator('.field__error').first().waitFor();
    assert.match(await sheet.innerText(), /kann ich nicht als Seite lesen/);
    await sheet.locator('input[name="pages"]').fill('3-4');
    await sheet.locator('.toggle2__btn', { hasText: 'freiwillig' }).click();
    await sheet.locator('[data-action="save-manual"]').click();
    await page.waitForFunction(() => !document.querySelector('[data-sheet="manual"]'));
    await page.waitForSelector('.hw-subject');
    assert.match(await page.locator('[data-notice]').innerText(), /Die Aufgabe ist eingetragen/);
    assert.match(await page.locator('.hw-subject', { hasText: 'Kunst' }).innerText(), /Freiwillig[\s\S]*Bild zum Winter malen[\s\S]*S\. 3–4/);
    const [manual] = await readStore(page, 'assignments');
    assert.equal(manual.source, 'manual');
    assert.equal(manual.weekId, '2026-KW49');
    assert.equal(manual.required, false);

    // Lokale Datei: kaputt → freundliche Meldung; gültig → importiert, Woche wechselt.
    const input = page.locator('[data-file-input]');
    await input.setInputFiles({ name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{ nicht json') });
    await page.waitForFunction(() => /kein lesbarer Wochenplan/.test(document.querySelector('[data-notice]')?.textContent ?? ''));
    await input.setInputFiles({
      name: 'woche.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture('week-2026-KW50.r1.json'))),
    });
    await page.waitForFunction(() => /KW 50/.test(document.querySelector('.hw-screen .cal-week-header__title')?.textContent ?? ''));
    await page.waitForSelector('.hw-task');
    assert.match(await page.locator('.hw-screen').innerText(), /Übungsseite zur Mathearbeit/);
    assert.equal((await packages(page)).filter((p) => p.weekId === '2026-KW50').length, 1, 'Standard-Paket angelegt');
    assert.ok((await readStore(page, 'subjects')).some((s) => s.name === 'Mathematik'), 'Fach angelegt');
    await shot(page, 'aufgaben-import');
  },
  { data: null },
);

// ---------------------------------------------------------------------- (g)
test('Konflikt: höhere Revision einer eingeplanten Aufgabe überschreibt nichts (g)', async ({ page, context }) => {
  await waitForImport(page);
  await page.locator(`[data-package-drag="${MA}"]`).click();
  await estimate(page, 45);
  await page.locator('[data-sheet="package"] [data-action="schedule"]').click();
  await page.waitForFunction(() => /Eingeplant/.test(document.querySelector('[data-sheet="package"] [data-summary]')?.textContent ?? ''));
  await closeSheet(page);
  const pkgBefore = await readStore(page, 'assignmentPackages', MA);
  const evBefore = await packageEvents(page);
  const taskBefore = await readStore(page, 'assignments', MA_TASK);

  await routeData(context, server({ kw49: 2 }));
  await openTab(page, 'Aufgaben');
  await page.locator('[data-action="check"]').click();
  await page.waitForSelector(`[data-conflict-target="${MA_TASK}"]`);
  // r2: Mathe-Seiten geändert, Deutsch steht nicht mehr im Plan → zwei Rückfragen
  assert.equal(await page.locator('[data-conflict-id]').count(), 2);
  const notice = page.locator(`[data-conflict-target="${MA_TASK}"]`);
  assert.match(await notice.innerText(), /Zu dieser Aufgabe gibt es eine Änderung/);
  assert.doesNotMatch(await notice.innerText(), /Revision/);
  await shot(page, 'aufgaben-konflikt');
  assert.deepEqual(await readStore(page, 'assignments', MA_TASK), taskBefore, 'Aufgabe unverändert');
  assert.deepEqual(await readStore(page, 'assignmentPackages', MA), pkgBefore, 'Paket unverändert');
  assert.deepEqual(await packageEvents(page), evBefore, 'Planung unverändert');
  // Neue Aufgabe der Revision (ohne Konflikt) kommt dazu.
  await page.waitForSelector('.hw-subject', { hasText: 'Sachunterricht' });

  await notice.locator('button', { hasText: 'Meins behalten' }).click();
  await page.waitForFunction((id) => !document.querySelector(`[data-conflict-target="${id}"]`), MA_TASK);
  assert.equal(await page.locator('[data-conflict-id]').count(), 1, 'die andere Rückfrage bleibt offen');
  assert.ok(await readStore(page, 'assignmentPackages', DE), 'Deutsch-Paket bleibt erhalten');
  assert.match(await page.locator('[data-notice]').innerText(), /Deine Planung bleibt/);
  assert.deepEqual((await readStore(page, 'assignments', MA_TASK)).pages, [24, 25, 26, 27]);
  assert.deepEqual(await packageEvents(page), evBefore);
});

// --------------------------------------------------------------------------
export async function runHomeworkTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of tests) {
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        const data = 'data' in t.options ? t.options.data : server({ kw49: 1 });
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport, { data });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await seed(page, WEEK_SEED);
          await t.fn({ page, cdp, context, viewport: vpName });
          if (shotsDir) await shot(page, `${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}`);
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
          const file = path.join(resultsDir, `hw-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${tests.length * 2} Aufgaben-Browser-Tests bestanden.` : `\n${failed} Aufgaben-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}

/** Nur fuer run.mjs: Anzahl der Tests. */
export const homeworkTestCount = () => tests.length * 2;
