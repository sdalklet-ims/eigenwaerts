// Hilfen fuer die Browser-Tests: Playwright (global), Touch per CDP, Testdaten.
// Alle Daten sind Fantasiedaten.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** Playwright ist global installiert (NODE_PATH); nicht ueber npm. */
export const { chromium } = require('playwright');

export const VIEWPORTS = {
  quer: { width: 1180, height: 820 },
  hochkant: { width: 820, height: 1180 },
};

/** Fester Tag: Mittwoch, 2. Dezember 2026 (KW 49). */
export const TODAY = new Date('2026-12-02T08:00:00+01:00');
export const MONDAY = '2026-11-30';
const T = '2026-11-01T10:00:00.000Z';

/**
 * Neue Seite mit Touch. `data`: Antworten fuer data/** (Pfad nach data/ → JSON oder
 * Funktion(route)); ohne Angabe ist data/ „offline“, damit die stille Update-Pruefung beim
 * Start nichts importiert (die Kalendertests bleiben unabhaengig von public/data).
 * `onboarding`: 'done' (Standard) legt ein abgeschlossenes Fantasie-Profil direkt in IndexedDB
 * an und laedt neu – wie bei jemandem, der die Kennenlernreise schon hinter sich hat;
 * 'show' laesst die Kennenlernreise stehen (Tests der Kennenlernreise selbst).
 * `clock`: 'fixed' (Standard, Uhr steht) oder 'running' (Uhr laeuft ab TODAY weiter).
 * `reducedMotion`: 'no-preference' (Standard) oder 'reduce'; `onContext(context)` laeuft vor dem ersten Laden.
 */
export async function newTouchPage(
  browser,
  baseUrl,
  viewport,
  { data = null, onboarding = 'done', clock = 'fixed', acceptDownloads = false, reducedMotion = 'no-preference', onContext = null } = {},
) {
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: 'block',
    acceptDownloads,
    reducedMotion,
  });
  // Optional (Phase 8): z.B. Netzwerk-Mitschnitt schon vor dem ersten Laden anhängen.
  if (onContext) await onContext(context);
  if (clock === 'running') await context.clock.install({ time: TODAY });
  else await context.clock.setFixedTime(TODAY);
  await routeData(context, data);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await page.goto(baseUrl);
  await page.waitForSelector('.planner__grid[data-status="ready"], [data-onboarding]');
  if (onboarding === 'done' && (await page.locator('[data-onboarding]').count()) > 0) {
    await completeOnboardingBySeed(page);
  }
  return { context, page, cdp };
}

/** Fantasie-Profil mit abgeschlossener Kennenlernreise (kein Name, nichts Persoenliches). */
export const DONE_PROFILE = {
  id: 'profil',
  schemaVersion: 1,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  firstName: '',
  grade: null,
  avatar: null,
  interests: [],
  onboardingCompletedAt: '2026-11-01T10:00:00.000Z',
  age: null,
  avatarImage: null,
};

/** Schreibt das Profil per IndexedDB und laedt neu, bis der Kalender bereit ist. */
export async function completeOnboardingBySeed(page, profile = DONE_PROFILE) {
  await seed(page, { profile: [profile] });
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

const event = (id, title, kind, collisionClass, date, startTime, endTime) => ({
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
  packageRef: null,
  hortContainerId: null,
  notes: null,
});

/** Realistisch gefuellte Fantasie-Woche (KW 49/2026). */
export const WEEK_SEED = {
  recurringEvents: [
    series('serie:schule', 'Schule', 'schule', 'exklusiv', [1, 2, 3, 4, 5], '08:00', '13:00'),
    series('serie:hort', 'Hort', 'hort', 'rahmen', [1, 2, 3, 4], '13:00', '16:00'),
    series('serie:schwimmen', 'Schwimmen', 'sport', 'exklusiv', [2], '16:30', '17:30'),
  ],
  calendarEvents: [
    event('termin:lesen', 'Lesen', 'lernen', 'aufgabe', '2026-11-30', '13:00', '13:30'),
    event('termin:mathe', 'Mathe', 'lernen', 'aufgabe', '2026-12-02', '14:00', '14:30'),
    event('termin:tanzen', 'Tanzen', 'tanzen', 'exklusiv', '2026-12-03', '16:30', '17:15'),
    event('termin:spielen', 'Spielen', 'spielen', 'flexibel', '2026-12-04', '15:00', '17:00'),
    event('termin:musik', 'Gitarre', 'sonstiges', 'exklusiv', '2026-12-01', '17:45', '18:30'),
  ],
  hortContainers: [],
};

/** Schreibt Daten direkt in IndexedDB (Datenbank wurde von der App angelegt) und laedt neu. */
export async function seed(page, data, { waitFor = '.planner__grid[data-status="ready"]' } = {}) {
  await page.evaluate(async (d) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('eigenwaerts');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const stores = Object.keys(d);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite');
      for (const s of stores) for (const v of d[s]) tx.objectStore(s).put(v);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, data);
  await page.reload();
  await page.waitForSelector(waitFor);
}

export async function readStore(page, store, id) {
  return page.evaluate(
    async ({ store, id }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('eigenwaerts');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const value = await new Promise((resolve, reject) => {
        const r = id ? db.transaction(store).objectStore(store).get(id) : db.transaction(store).objectStore(store).getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      db.close();
      return value;
    },
    { store, id },
  );
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mittelpunkt eines Elements (Viewport-Koordinaten). */
export async function centerOf(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element nicht sichtbar');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** Touch-Geste per CDP: Finger auf, optional halten, in Schritten bewegen, loslassen. */
export async function touchDrag(cdp, from, to, { holdMs = 0, steps = 12, stepMs = 16, releaseHoldMs = 60 } = {}) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  if (holdMs > 0) await sleep(holdMs);
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    await sleep(stepMs);
  }
  if (releaseHoldMs > 0) await sleep(releaseHoldMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Finger auf, bewegen, aber noch nicht loslassen (fuer Pruefungen waehrend des Ziehens). */
export async function touchDown(cdp, p) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
}
export async function touchMoveTo(cdp, from, to, steps = 10, stepMs = 16) {
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    await sleep(stepMs);
  }
}
export async function touchUp(cdp) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function tap(cdp, p) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
  await sleep(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export function block(page, id) {
  return page.locator(`.cal-block[data-block-id="${id}"]`);
}

/** Netzwerk-Mocking fuer data/index.json und Wochen-JSONs (Fantasiedaten). */
export async function routeData(context, data) {
  await context.unroute('**/data/**').catch(() => undefined);
  await context.route('**/data/**', async (route) => {
    if (!data || data.offline) return route.abort('internetdisconnected');
    const url = new URL(route.request().url());
    const key = url.pathname.replace(/^.*\/data\//, '');
    const body = data.files?.[key];
    if (body === undefined) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
  });
}
