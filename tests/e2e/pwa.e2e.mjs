// Browser-Tests für PWA/Offline und App-Update (Phase 8) – MIT echtem Service Worker.
// Abnahmefälle 17 (App-Update erhält alle Daten) und 18 (vergangene Wochen offline).
//
// Anders als die übrigen Browser-Tests (dort ist der Service Worker blockiert) startet diese
// Datei eigene `vite preview`-Server unter /eigenwaerts/ und lässt den Service Worker zu:
// - „alter Stand“ = dist/ (aus npm run build),
// - „neuer Stand“ = ein zweiter, echter Build mit anderer Build-Kennung
//   (test-results/pwa-dist-next, EIGENWAERTS_BUILD=next) auf demselben Port (gleicher Ursprung,
//   also dieselbe IndexedDB und dieselbe Service-Worker-Registrierung).
// Wochenpläne kommen aus public/data (Fantasiedaten), nicht aus Netzwerk-Mocks, weil
// Playwright Anfragen des Service Workers nicht umleiten kann.
//
// Nur Chromium. Echtes iPad-Safari (Home-Bildschirm-App, Speicher-Räumung durch iOS,
// Update-Verhalten der installierten PWA) ist damit NICHT geprüft.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DONE_PROFILE, TODAY, VIEWPORTS, chromium, readStore, sleep } from './helpers.mjs';
import { PAST, SNAPSHOT } from './weekbook.e2e.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const resultsDir = path.resolve(root, 'test-results');
const NEXT_DIST = path.join(resultsDir, 'pwa-dist-next');
const PORT = Number(process.env.E2E_PWA_PORT ?? 4185);
const BASE_URL = `http://127.0.0.1:${PORT}/eigenwaerts/`;
const ORIGIN = `http://127.0.0.1:${PORT}`;

const STORES = [
  'weekSnapshots',
  'assignments',
  'exams',
  'importConflicts',
  'profile',
  'settings',
  'learningProfiles',
  'subjects',
  'recurringEvents',
  'calendarEvents',
  'hortContainers',
  'assignmentPackages',
  'examLearningPackages',
  'dailyReflections',
  'examReflections',
  'weeklyReflections',
  'insights',
];

const T = '2026-11-20T07:00:00.000Z';
const base = (id) => ({ id, schemaVersion: 1, createdAt: T, updatedAt: T });

/** Ergänzt PAST um die übrigen Datenbereiche – auch Datensätze im „alten“ Format ohne Zusatzfelder. */
const EXTRA = {
  ...SNAPSHOT,
  hortContainers: [{ ...base('hort:2026-11-23'), title: 'Hort', date: '2026-11-23', startTime: '13:00', endTime: '15:00', recurringEventId: 'serie:hort', notes: null }],
  examLearningPackages: [
    {
      ...base('lern:sachkunde-1'),
      examId: 'EX-2026-11-26-SU',
      title: 'Wetter wiederholen',
      topics: ['Wetter'],
      plannedMinutes: 30,
      status: 'geschafft',
      order: 0,
      calendarEventId: null,
      completedAt: '2026-11-25T15:00:00.000Z',
    },
  ],
  examReflections: [
    // älteres Format (Phase 1) ohne die Phase-5-Felder
    { ...base('pruefungsreflexion:EX-2026-11-26-SU'), examId: 'EX-2026-11-26-SU', date: '2026-11-26', feltPrepared: 3, whatHelped: 'Karteikarten', nextTime: null },
  ],
  settings: [
    {
      ...base('einstellungen'),
      dataBaseUrl: 'data/',
      dayStart: '07:00',
      dayEnd: '19:00',
      defaultPackageMinutes: 15,
      reducedMotion: false,
      lastIndexCheckAt: null,
      lastBackupAt: null,
      accentColor: '--color-sky',
      dailyReflectionDismissedOn: '2026-11-30',
      insightRuleMemos: [{ ruleId: 'ruhe-geholfen', lastSuggestedAt: T, closedAt: T }],
      learningCheckInPostponedOn: null,
    },
  ],
  // Eine bereits entschiedene Änderung (älterer Konflikt) – damit auch dieser Bereich gefüllt ist.
  importConflicts: [
    {
      ...base('konflikt:2026-KW48:EX-2026-11-26-SU'),
      weekId: '2026-KW48',
      revision: 2,
      targetId: 'EX-2026-11-26-SU',
      status: 'beibehalten',
      resolvedAt: T,
      message: 'Die Klassenarbeit steht nicht mehr im Wochenplan.',
      affectedPackageIds: ['lern:sachkunde-1'],
      hasProgress: true,
      kind: 'pruefung-entfernt',
      current: PAST.exams[0],
    },
  ],
  insights: [
    {
      ...base('entdeckung:eigene'),
      text: 'Ich arbeite gern am Fenster.',
      ruleId: null,
      sources: [{ type: 'selbst' }],
      status: 'geaendert',
      decidedAt: T,
    },
  ],
};

// ------------------------------------------------------------------ Server
let server = null;

async function waitForServer(url, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // noch nicht bereit
    }
    await sleep(150);
  }
  throw new Error(`vite preview antwortet nicht unter ${url}`);
}

async function startServer(outDir) {
  await stopServer();
  // --bypass-lock: eigener Server neben dem von run.mjs (Vite 8 sperrt sonst einen zweiten preview).
  server = spawn('npx', ['vite', 'preview', '--outDir', outDir, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  try {
    await waitForServer(BASE_URL);
  } catch (error) {
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n${log}`);
  }
}

async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  try {
    process.kill(-s.pid, 'SIGTERM');
  } catch {
    // schon beendet
  }
  // Port wirklich frei?
  const until = Date.now() + 10000;
  while (Date.now() < until) {
    try {
      await fetch(BASE_URL);
    } catch {
      return;
    }
    await sleep(100);
  }
}

function buildNext() {
  const res = spawnSync('npx', ['vite', 'build', '--outDir', NEXT_DIST, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: root,
    env: { ...process.env, EIGENWAERTS_BUILD: 'next' },
    encoding: 'utf8',
  });
  if (res.status !== 0) throw new Error(`Zweiter Build fehlgeschlagen:\n${res.stdout}\n${res.stderr}`);
}

// ------------------------------------------------------------------ Hilfen
async function newSwPage(browser, viewport) {
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: 'allow',
  });
  await context.clock.setFixedTime(TODAY);
  const requests = [];
  context.on('request', (r) => requests.push({ url: r.url(), sw: Boolean(r.serviceWorker()) }));
  const page = await context.newPage();
  return { context, page, requests };
}

/** Wartet, bis der Service Worker aktiv ist und die Seite kontrolliert (nach einem Neuladen). */
async function waitForController(page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload();
  }
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 10000 });
}

async function writeStores(page, data) {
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
}

async function dumpAll(page) {
  const out = {};
  for (const s of STORES) out[s] = await readStore(page, s);
  return out;
}

async function waitFor(page, store, predicate, timeoutMs = 10000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = await readStore(page, store);
    if (predicate(v)) return v;
    if (Date.now() > until) throw new Error(`Zeitüberschreitung: ${store}`);
    await sleep(100);
  }
}

/** Erster Start, abgeschlossene Kennenlernreise, Fantasie-Woche; danach kontrolliert der SW. */
async function prepare(page) {
  await page.goto(BASE_URL);
  await page.waitForSelector('[data-onboarding], .planner__grid[data-status="ready"]');
  // Erst wenn der Service Worker die Seite kontrolliert, laufen alle data/-Abrufe über ihn.
  await waitForController(page);
  await page.waitForSelector('[data-onboarding]');
  await writeStores(page, { profile: [DONE_PROFILE] });
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  // Stiller Start-Abgleich holt KW49 aus public/data (über den Service Worker, NetworkFirst).
  await waitFor(page, 'weekSnapshots', (l) => l.some((s) => s.weekId === '2026-KW49'));
  await waitFor(page, 'assignmentPackages', (l) => l.length >= 3);
  await writeStores(page, { ...PAST, ...EXTRA });
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
}

async function openTab(page, id) {
  await page.locator(`.tabbar__item[data-tab="${id}"]`).click();
  const ready = {
    woche: '.planner__grid[data-status="ready"]',
    aufgaben: '.hw-screen[data-status="ready"]',
    arbeiten: '[data-exams][data-status="ready"]',
    heute: '[data-daily][data-status="ready"]',
    ich: '.me[data-status="ready"]',
  }[id];
  await page.waitForSelector(ready);
}

function assertOwnRequestsOnly(requests) {
  const bad = requests.filter((r) => !r.url.startsWith(`${ORIGIN}/eigenwaerts/`));
  assert.deepEqual(bad, [], 'nur eigene Pfade unter /eigenwaerts/');
}

const tests = [];
const test = (name, fn, options = {}) => tests.push({ name, fn, ...options });

// ------------------------------------------------------------------ PWA-Grundlagen
test('PWA: iOS-Meta, Manifest, Precache ohne data/, NetworkFirst-Rückfall offline', async ({ page, context, requests }) => {
  await prepare(page);
  // iOS/Home-Bildschirm
  const head = await page.evaluate(() => ({
    viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
    capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content'),
    status: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.getAttribute('content'),
    title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content'),
    touchIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
    theme: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    lang: document.documentElement.lang,
  }));
  assert.match(head.viewport, /viewport-fit=cover/);
  assert.equal(head.capable, 'yes');
  assert.equal(head.status, 'default');
  assert.equal(head.title, 'eigenwärts.');
  assert.equal(head.touchIcon, '/eigenwaerts/icons/apple-touch-icon.png');
  assert.equal(head.manifest, '/eigenwaerts/manifest.webmanifest');
  assert.equal(head.theme, '#F8F6F0');
  assert.equal(head.lang, 'de');
  const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  assert.equal(manifest.scope, '/eigenwaerts/');
  assert.equal(manifest.start_url, '/eigenwaerts/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'));
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
  const iconSize = await page.evaluate(async () => {
    const img = new Image();
    img.src = 'icons/apple-touch-icon.png';
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.deepEqual(iconSize, [180, 180], 'apple-touch-icon 180×180');

  // Caches: App-Shell im Precache, data/ nur im Laufzeit-Cache (NetworkFirst)
  // Der stille Start-Abgleich lief über den Service Worker (NetworkFirst) – abwarten.
  const until = Date.now() + 10000;
  for (;;) {
    const keys = await page.evaluate(async () => (await (await caches.open('eigenwaerts-wochenplaene')).keys()).map((r) => r.url));
    if (keys.some((k) => k.endsWith('/data/index.json')) && keys.some((k) => k.endsWith('/data/weeks/2026-KW49.json'))) break;
    if (Date.now() > until) throw new Error(`NetworkFirst-Cache unvollständig: ${JSON.stringify(keys)}`);
    await sleep(150);
  }
  const caches_ = await page.evaluate(async () => {
    const out = {};
    for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname);
    return out;
  });
  const precacheName = Object.keys(caches_).find((k) => k.startsWith('workbox-precache'));
  assert.ok(precacheName, 'Precache vorhanden');
  const pre = caches_[precacheName];
  for (const need of [/\/index\.html$/, /\/assets\/index-.*\.js$/, /\/assets\/index-.*\.css$/, /\/fonts\/nunito-latin-400-normal\.woff2$/, /\/manifest\.webmanifest$/]) {
    assert.ok(pre.some((p) => need.test(p)), `Precache enthält ${need}`);
  }
  assert.equal(pre.filter((p) => p.includes('/data/')).length, 0, 'data/ nie im Precache');
  const runtime = caches_['eigenwaerts-wochenplaene'] ?? [];
  assert.ok(runtime.includes('/eigenwaerts/data/index.json'), 'index.json im NetworkFirst-Cache');
  assert.ok(runtime.includes('/eigenwaerts/data/weeks/2026-KW49.json'), 'Wochenplan im NetworkFirst-Cache');

  // Offline: NetworkFirst fällt auf den zuletzt geladenen Stand zurück; Unbekanntes scheitert leise.
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    const a = await fetch('data/index.json?t=12345', { cache: 'no-store' }).then((r) => r.status).catch(() => 'fehler');
    const b = await fetch('data/weeks/2026-KW50.json').then((r) => r.status).catch(() => 'fehler');
    return { a, b };
  });
  assert.equal(offline.a, 200, 'index.json kommt offline aus dem Cache');
  assert.notEqual(offline.b, 200, 'ungeladene Woche ist offline nicht da');
  await context.setOffline(false);
  assertOwnRequestsOnly(requests);
});

// ------------------------------------------------------------------ Fall 18
test('(18) Offline: App startet, alle Tabs, Wochenbuch und vergangene Woche lesbar, freundlicher Hinweis', async ({ page, context, requests }) => {
  await prepare(page);
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  assert.ok((await page.locator('.cal-block').count()) > 0, 'Kalender zeigt Einträge');

  await openTab(page, 'aufgaben');
  assert.match(await page.locator('.hw-screen').innerText(), /Seiten 24 bis 27/);
  // Aktiv nach neuen Wochen schauen: freundlich, nichts blockiert, alles bleibt
  await page.locator('[data-action="check"]').click();
  await page.waitForFunction(() => {
    const t = (document.querySelector('[data-notice]')?.textContent ?? '').trim();
    return t.length > 0 && !/Ich schaue nach/.test(t);
  });
  const notice = await page.locator('[data-notice]').innerText();
  assert.match(notice, /Gerade kein Internet|Alles ist auf dem neuesten Stand|trotzdem da/);
  assert.equal(await page.locator('[role="alert"]').count(), 0, 'kein Fehlerdialog');
  assert.match(await page.locator('.hw-screen').innerText(), /Seiten 24 bis 27/);

  await openTab(page, 'arbeiten');
  await openTab(page, 'heute');
  await openTab(page, 'ich');
  await page.locator('[data-tile="wochenbuch"]').click();
  const wb = page.locator('dialog[data-sheet="wochenbuch"]');
  await wb.locator('[data-open-week="2026-KW48"]').click();
  const detail = wb.locator('[data-week-detail="2026-KW48"]');
  await detail.waitFor();
  const text = await detail.innerText();
  assert.match(text, /Seiten 10 bis 12 bearbeiten/);
  assert.match(text, /Am Freitag ist Wandertag\./);
  assert.match(text, /Uhrzeit unbekannt/);
  await wb.locator('[data-action="weekbook-back"]').click();
  await wb.locator('[data-open-week="2026-KW49"]').click();
  await wb.locator('[data-week-detail="2026-KW49"]').waitFor();
  assert.match(await wb.locator('[data-week-detail="2026-KW49"]').innerText(), /Seiten 24 bis 27/);
  await context.setOffline(false);
  assertOwnRequestsOnly(requests);
});

// ------------------------------------------------------------------ Fall 17
test(
  '(17) App-Update: Hinweis wartet auf offenes Fenster, „Später“ möglich, nach dem Update sind alle Daten da',
  async ({ page, requests }) => {
    await prepare(page);
    const oldBuild = await page.locator('.app').getAttribute('data-build');
    assert.ok(oldBuild && oldBuild !== 'next', 'alter Stand läuft');
    // Daten: echter Start-Abgleich (KW49 aus public/data) + Fantasie-Wochen in allen Datenbereichen,
    // teils im älteren Format ohne Zusatzfelder.
    const before = await dumpAll(page);
    for (const s of STORES) assert.ok(before[s].length > 0, `vor dem Update: ${s} gefüllt`);
    const counts = Object.fromEntries(STORES.map((s) => [s, before[s].length]));

    // Ein Fenster ist offen, während die neue Version bereitsteht → kein Hinweis
    await openTab(page, 'ich');
    await page.locator('[data-tile="profil"]').click();
    await page.locator('dialog[data-sheet="profil"]').waitFor();

    await startServer(NEXT_DIST);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting), null, { timeout: 15000 });
    await sleep(2000);
    assert.equal(await page.locator('[data-update-banner]').count(), 0, 'kein Hinweis, solange ein Fenster offen ist');
    await page.locator('dialog[data-sheet="profil"] [data-action="close"]').click();
    const banner = page.locator('[data-update-banner]');
    await banner.waitFor({ timeout: 5000 });
    assert.match(await banner.innerText(), /neue Version von eigenwärts\..*bleiben erhalten/s);
    const sizes = await banner.locator('button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    assert.ok(sizes.every((h) => h >= 48), `Touch-Flächen im Hinweis: ${sizes}`);

    // „Später“: nichts lädt neu, alte Version läuft weiter
    await banner.locator('[data-action="update-later"]').click();
    await banner.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.app').getAttribute('data-build'), oldBuild);
    await sleep(1600);
    assert.equal(await page.locator('[data-update-banner]').count(), 0, 'bleibt nach „Später“ in dieser Sitzung weg');

    // Nächster Start: wieder angeboten; „Jetzt aktualisieren“ lädt die neue Version
    await page.reload();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    await page.locator('[data-update-banner]').waitFor({ timeout: 8000 });
    await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.locator('[data-action="update-now"]').click()]);
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-build') === 'next', null, { timeout: 10000 });

    const after = await dumpAll(page);
    const norm = (d) => ({ ...d, settings: d.settings.map(({ lastIndexCheckAt: _x, updatedAt: _y, ...rest }) => rest) });
    assert.deepEqual(norm(after), norm(before), 'alle Datenbereiche unverändert');
    assert.deepEqual(Object.fromEntries(STORES.map((s) => [s, after[s].length])), counts);

    // Sichtbar in der neuen Version: Wochenbuch mit vergangener Woche, Aufgaben der Woche
    await openTab(page, 'ich');
    await page.locator('[data-tile="wochenbuch"]').click();
    const wb = page.locator('dialog[data-sheet="wochenbuch"]');
    await wb.locator('[data-open-week="2026-KW48"]').click();
    await wb.locator('[data-week-detail="2026-KW48"]').waitFor();
    await wb.locator('[data-action="close"]').click();
    await openTab(page, 'aufgaben');
    assert.match(await page.locator('.hw-screen').innerText(), /Seiten 24 bis 27/);
    assertOwnRequestsOnly(requests);
  },
  { viewports: ['quer'] },
);

// ------------------------------------------------------------------ Ablauf
export async function runPwaTests() {
  mkdirSync(resultsDir, { recursive: true });
  buildNext();
  const browser = await chromium.launch();
  let failed = 0;
  let ran = 0;
  const only = process.env.E2E_GREP ? new RegExp(process.env.E2E_GREP) : null;
  const selected = only ? tests.filter((t) => only.test(t.name)) : tests;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of selected) {
        if (t.viewports && !t.viewports.includes(vpName)) continue;
        ran++;
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        await startServer(path.join(root, 'dist'));
        const { context, page, requests } = await newSwPage(browser, viewport);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await t.fn({ page, context, requests, viewport: vpName });
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
          const file = path.join(resultsDir, `pwa-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
    await stopServer();
  }
  console.log(failed === 0 ? `\nAlle ${ran} PWA-Browser-Tests bestanden.` : `\n${failed} PWA-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
