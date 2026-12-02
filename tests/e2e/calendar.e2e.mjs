// Browser-Tests des Wochenkalenders mit Touch-Emulation (Chromium, CDP-Touch-Events).
// Geprueft in iPad-Viewports quer (1180x820) und hochkant (820x1180).
// Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VIEWPORTS,
  WEEK_SEED,
  block,
  centerOf,
  chromium,
  newTouchPage,
  readStore,
  seed,
  sleep,
  tap,
  touchDown,
  touchDrag,
  touchMoveTo,
  touchUp,
} from './helpers.mjs';

const PX_PER_HOUR = 80;
const DAY_START = 7 * 60;
const HOLD_MS = 400; // > 250 ms langes Druecken
const HORT_MI = 'serie:hort@2026-12-02';
const resultsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results');

/** Bildschirmposition einer Minute in einer Tagesspalte (0 = Montag). */
async function pointAt(page, dayIndex, minute) {
  const rect = await page.locator(`[data-day-body][data-day-index="${dayIndex}"]`).boundingBox();
  return { x: rect.x + rect.width * 0.7, y: rect.y + ((minute - DAY_START) / 60) * PX_PER_HOUR };
}

/** Zeigt 12:30 bis ca. 18:00 an. */
async function scrollToAfternoon(page) {
  await page.locator('.cal__scroll').evaluate((el) => (el.scrollTop = 5.5 * 80));
  await sleep(100);
}

async function event(page, id) {
  return readStore(page, 'calendarEvents', id);
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// --------------------------------------------------------------------------
test('normales Wischen scrollt die Fläche und verschiebt nichts', async ({ page, cdp }) => {
  const scroller = page.locator('.cal__scroll');
  const before = await scroller.evaluate((el) => el.scrollTop);
  const start = await pointAt(page, 2, 11 * 60); // mitten in der Schule (Mittwoch)
  await touchDrag(cdp, start, { x: start.x, y: start.y - 260 }, { steps: 10, stepMs: 10, releaseHoldMs: 0 });
  await sleep(500);
  const after = await scroller.evaluate((el) => el.scrollTop);
  assert.ok(after > before + 100, `Fläche sollte scrollen (vorher ${before}, nachher ${after})`);
  assert.equal(await page.locator('.cal-ghost').count(), 0, 'kein Ziehen gestartet');
  assert.equal(await page.locator('[data-sheet]').count(), 0, 'kein Sheet geöffnet');
  const series = await readStore(page, 'recurringEvents', 'serie:schule');
  assert.deepEqual(series.exceptionDates, []);
  assert.equal(series.startTime, '08:00');
  assert.equal((await readStore(page, 'calendarEvents')).length, WEEK_SEED.calendarEvents.length);
});

test('Lernzeit per Long-Press in 15-Min-Schritten verschieben (5/6)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  const { x, y } = await centerOf(block(page, 'termin:mathe')); // Mi 14:00–14:30, Mitte = 14:15
  const scrollBefore = await page.locator('.cal__scroll').evaluate((el) => el.scrollTop);
  await touchDown(cdp, { x, y });
  await sleep(HOLD_MS);
  // 20 px = 15 Min. Erst 20 px nach unten → 14:15–14:45
  await touchMoveTo(cdp, { x, y }, { x, y: y + 20 }, 6);
  await page.waitForSelector('[data-drag-label]');
  assert.match(await page.locator('[data-drag-label]').innerText(), /14:15 – 14:45/);
  // insgesamt 78 px (≈58 Min) → gerastert auf +60 Min = 15:00–15:30
  await touchMoveTo(cdp, { x, y: y + 20 }, { x, y: y + 78 }, 6);
  const label = await page.locator('[data-drag-label]').innerText();
  assert.match(label, /15:00 – 15:30/);
  assert.match(label, /Passt/);
  assert.equal(await page.locator('.cal-target-line').count(), 1);
  assert.equal(await page.locator('.cal__scroll').evaluate((el) => el.scrollTop), scrollBefore, 'beim Ziehen scrollt nichts');
  await touchUp(cdp);
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  const e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '15:00');
  assert.equal(e.endTime, '15:30');
  assert.equal(e.date, '2026-12-02');
  assert.equal(await page.locator('[data-sheet]').count(), 0, 'nach dem Ziehen öffnet sich kein Sheet');
});

test('Aufgabe zwischen Tagen in einen Hort legen (8)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  const from = await centerOf(block(page, 'termin:lesen')); // Mo 13:00–13:30
  const target = await pointAt(page, 3, 14 * 60 + 15); // Do 14:15 (Finger in Blockmitte → Beginn 14:00)
  await touchDrag(cdp, from, target, { holdMs: HOLD_MS, steps: 14 });
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  const e = await event(page, 'termin:lesen');
  assert.equal(e.date, '2026-12-03');
  assert.equal(e.startTime, '14:00');
  assert.equal(e.endTime, '14:30');
  assert.equal(e.hortContainerId, 'serie:hort@2026-12-03');
  assert.ok(await block(page, 'termin:lesen').evaluate((el) => el.classList.contains('cal-block--nested')), 'im Hort eingerückt');
});

test('Aufgabe in Schultermin wird abgelehnt und springt zurück (9)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  const blk = block(page, 'termin:mathe');
  const before = await blk.boundingBox();
  const from = await centerOf(blk);
  await touchDown(cdp, from);
  await sleep(HOLD_MS);
  const target = { x: from.x, y: from.y - 100 }; // 75 Min früher → 12:45, Schule bis 13:00
  await touchMoveTo(cdp, from, target, 10);
  assert.match(await page.locator('[data-drag-label]').innerText(), /12:45 – 13:15[\s\S]*Hier geht es nicht/);
  await touchUp(cdp);
  await page.waitForSelector('.toast');
  assert.match(await page.locator('.toast').innerText(), /Um diese Zeit ist schon Schule/);
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  const after = await blk.boundingBox();
  assert.equal(Math.round(after.y), Math.round(before.y), 'Block steht wieder am alten Platz');
  const e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '14:00');
  assert.equal(e.updatedAt, WEEK_SEED.calendarEvents[1].updatedAt, 'nichts gespeichert');
});

test('Größenänderung per Griff in 15-Min-Schritten (7)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  // Langes Drücken ohne Bewegung wählt den Block aus → Griffe erscheinen.
  const c = await centerOf(block(page, 'termin:mathe'));
  await touchDown(cdp, c);
  await sleep(HOLD_MS);
  await touchUp(cdp);
  const handle = page.locator('[data-resize-handle="end"][data-block-id="termin:mathe"]');
  await handle.waitFor();
  const hb = await handle.boundingBox();
  assert.ok(hb.height >= 44, `Trefferfläche des Griffs mindestens 44 px (ist ${hb.height})`);
  const grip = await centerOf(handle.locator('.cal-handle__grip'));
  await touchDown(cdp, grip);
  await touchMoveTo(cdp, grip, { x: grip.x, y: grip.y + 41 }, 8); // ≈ +30 Min
  assert.match(await page.locator('[data-drag-label]').innerText(), /14:00 – 15:00/);
  await touchUp(cdp);
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  let e = await event(page, 'termin:mathe');
  assert.equal(e.endTime, '15:00');
  // Oberen Griff: Beginn auf 14:15, Mindestdauer bleibt gewahrt
  const top = page.locator('[data-resize-handle="start"][data-block-id="termin:mathe"]');
  const tg = await centerOf(top.locator('.cal-handle__grip'));
  await touchDrag(cdp, tg, { x: tg.x, y: tg.y + 200 }, { steps: 8 });
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '14:45');
  assert.equal(e.endTime, '15:00', 'mindestens 15 Minuten');
});

test('Hort verkürzen: Aufgabe bleibt, freundliche Rückfrage (10)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  // Hort am Mittwoch über den Streifen links auswählen (lang drücken, nicht bewegen)
  const hort = block(page, HORT_MI);
  const hb = await hort.boundingBox();
  const p = { x: hb.x + 14, y: hb.y + hb.height - 30 };
  await touchDown(cdp, p);
  await sleep(HOLD_MS);
  await touchUp(cdp);
  const grip = await centerOf(page.locator(`[data-resize-handle="end"][data-block-id="${HORT_MI}"] .cal-handle__grip`));
  await touchDrag(cdp, grip, { x: grip.x, y: grip.y - 160 }, { steps: 12 }); // 16:00 → 14:00
  await page.getByRole('button', { name: 'Nur diesen Termin' }).click();
  const sheet = page.locator('[data-sheet="entry"]');
  await sheet.waitFor();
  assert.match(
    await sheet.locator('.sheet__intro').innerText(),
    /Du möchtest heute früher aus dem Hort gehen\. Wann möchtest du stattdessen Mathe machen\?/,
  );
  const e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '14:00', 'Aufgabe unverändert');
  assert.equal(e.endTime, '14:30');
  const horts = await readStore(page, 'hortContainers');
  assert.equal(horts.length, 1);
  assert.equal(horts[0].endTime, '14:00');
  const series = await readStore(page, 'recurringEvents', 'serie:hort');
  assert.equal(series.endTime, '16:00', 'Serie bleibt');
  assert.deepEqual(series.exceptionDates, ['2026-12-02']);
  await sheet.getByRole('button', { name: /Passt so/ }).click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet]'));
  assert.ok(await block(page, 'termin:mathe').isVisible());
});

test('Tippen-Alternative, Speichern ohne Button, Neuladen und Rückgängig', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  await tap(cdp, await centerOf(block(page, 'termin:mathe')));
  const sheet = page.locator('[data-sheet="entry"]');
  await sheet.waitFor();
  await sheet.locator('[data-step="beginn-plus"]').click();
  await page.waitForFunction(() => document.querySelector('[data-summary]')?.textContent?.includes('14:15 – 14:45'));
  await sheet.getByRole('button', { name: /^Donnerstag/ }).click();
  await page.waitForFunction(() => document.querySelector('[data-summary]')?.textContent?.startsWith('Donnerstag'));
  await sheet.locator('[data-step="dauer-plus"]').click();
  await page.waitForFunction(() => document.querySelector('[data-summary]')?.textContent?.includes('14:15 – 15:00'));
  // In die Schule geht es auch per Sheet nicht – freundliche Meldung, nichts geändert
  await sheet.locator('[data-select="beginn"]').selectOption(String(10 * 60));
  await page.waitForFunction(() => document.querySelector('.sheet__message--shown'));
  assert.match(await sheet.locator('.sheet__message').innerText(), /Schule/);
  await sheet.getByRole('button', { name: /Fertig/ }).click();

  let e = await event(page, 'termin:mathe');
  assert.deepEqual([e.date, e.startTime, e.endTime], ['2026-12-03', '14:15', '15:00']);

  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  const box = await block(page, 'termin:mathe').boundingBox();
  const thu = await page.locator('[data-day-body][data-day-index="3"]').boundingBox();
  assert.ok(box.x > thu.x && box.x < thu.x + thu.width, 'nach Neuladen am Donnerstag');

  // Rückgängig ist nach dem Neuladen leer – also neue Schritte machen und zurücknehmen.
  await scrollToAfternoon(page);
  await tap(cdp, await centerOf(block(page, 'termin:mathe')));
  await sheet.waitFor();
  await sheet.locator('[data-step="beginn-minus"]').click();
  await page.waitForFunction(() => document.querySelector('[data-summary]')?.textContent?.includes('14:00 – 14:45'));
  await sheet.getByRole('button', { name: /Fertig/ }).click();
  const undo = page.locator('[data-action="undo"]');
  assert.match(await undo.getAttribute('aria-label'), /Rückgängig: „Mathe“ verschoben/);
  await undo.click();
  await page.waitForFunction(() => document.querySelector('[data-action="undo"]')?.hasAttribute('disabled'));
  e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '14:15');
  await page.locator('[data-action="redo"]').click();
  await page.waitForFunction(() => document.querySelector('[data-action="redo"]')?.hasAttribute('disabled'));
  e = await event(page, 'termin:mathe');
  assert.equal(e.startTime, '14:00');
});

test('Lernzeit anlegen durch Tippen auf freie Fläche (ohne Paket)', async ({ page, cdp }) => {
  await scrollToAfternoon(page);
  await tap(cdp, await pointAt(page, 4, 13 * 60 + 40)); // Freitag 13:30
  const sheet = page.locator('[data-sheet="create"]');
  await sheet.waitFor();
  assert.equal(await sheet.locator('[data-kind-option="lernen"]').getAttribute('aria-pressed'), 'true');
  await sheet.locator('input').fill('Englisch');
  await sheet.locator('[data-action="create"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet]'));
  const all = await readStore(page, 'calendarEvents');
  const created = all.find((x) => x.title === 'Englisch');
  assert.ok(created);
  assert.deepEqual(
    [created.kind, created.collisionClass, created.date, created.startTime, created.endTime, created.packageRef],
    ['lernen', 'aufgabe', '2026-12-04', '13:30', '14:00', null],
  );
  // Lernzeit auf geplantes Spielen: Rückfrage (Nein → nichts passiert)
  const from = await centerOf(block(page, created.id));
  const target = await pointAt(page, 4, 15 * 60 + 45);
  await touchDrag(cdp, from, target, { holdMs: HOLD_MS, steps: 10 });
  const dialog = page.locator('[data-sheet="choice"]');
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /Hier ist schon etwas Schönes geplant\. Soll die Aufgabe trotzdem hierhin\?/);
  await dialog.getByRole('button', { name: 'Nein' }).click();
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  assert.equal((await event(page, created.id)).startTime, '13:30');
});

test('Maus: Ziehen startet sofort (ohne langes Drücken)', async ({ page }) => {
  await scrollToAfternoon(page);
  const c = await centerOf(block(page, 'termin:mathe'));
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y + 10, { steps: 2 });
  await page.mouse.move(c.x, c.y + 40, { steps: 4 }); // +30 Min
  assert.match(await page.locator('[data-drag-label]').innerText(), /14:30 – 15:00/);
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('.cal-ghost'));
  assert.equal((await event(page, 'termin:mathe')).startTime, '14:30');
  assert.equal(await page.locator('[data-sheet]').count(), 0, 'kein Sheet nach dem Ziehen');
});

// --------------------------------------------------------------------------
export async function runCalendarTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of tests) {
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await seed(page, WEEK_SEED);
          await t.fn({ page, cdp });
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
          const file = path.join(resultsDir, `${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${tests.length * 2} Browser-Tests bestanden.` : `\n${failed} Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
