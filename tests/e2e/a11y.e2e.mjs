// Touch-/Zugänglichkeits-Sweep (Phase 8) und Netzwerk-Prüfung (Abnahmefall 20).
// Aufruf: E2E_ONLY=a11y npm run test:e2e
//
// Auf allen fünf Tabs und in allen erreichbaren Sheets, quer und hochkant:
// - Touch-Flächen ≥ 44 px (Ziel 48 px; begründete Ausnahmen in EXCEPTIONS),
// - kein horizontaler Überlauf (Seite und Sheet-Inhalt),
// - jeder Knopf hat einen zugänglichen Namen mit Buchstaben (nicht nur ein Symbol),
// - sichtbarer Fokus bei Tastaturbedienung (Tab),
// - keine Funktion nur per Hover (CSS-Regeln mit :hover blenden nichts ein),
// - Safe-Areas: mit emulierten Ränder (Home-Indikator 34 px, Statusleiste 24 px) bleibt die
//   Navigation unten frei und nichts liegt unter der Statusleiste,
// - prefers-reduced-motion (hochkant-Durchlauf): keine laufenden Animationen/Übergänge.
// Gleichzeitig wird JEDE Anfrage mitgeschrieben: nur eigene Pfade unter /eigenwaerts/
// (App-Dateien und data/), keine fremden Hosts (Fall 20). Fremde Anfragen werden abgebrochen.
//
// Nur Chromium-Emulation (Touch, isMobile). Echtes iPad-Safari (VoiceOver, Bildschirmtastatur,
// echte Safe-Areas, Zeigerverhalten) ist damit nicht geprüft.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIEWPORTS, chromium, newTouchPage, readStore, seed, sleep } from './helpers.mjs';
import { PAST, SNAPSHOT } from './weekbook.e2e.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, '../../test-results');
const fixture = (name) => JSON.parse(readFileSync(path.resolve(here, '../fixtures', name), 'utf8'));

const T = '2026-11-30T07:00:00.000Z';
const WED = '2026-12-02';
const TUE = '2026-12-01';
const MIN_TOUCH = 44;

/**
 * Begründete Ausnahmen von der Mindestgröße (Selektor → Grund). Alles andere muss ≥ 44 px sein.
 */
export const EXCEPTIONS = [
  ['.cal-block', 'Kalenderblock: Höhe folgt der Dauer (15 Min = ¼ Stunde). Antippen öffnet ein Sheet mit großen Knöpfen; Ziehen per Long-Press.'],
  ['.cal-handle', 'Größen-Griff am Kalenderblock: zusätzlich zur Dauer-Änderung im Sheet (große ±-Knöpfe).'],
  ['.wbk-mini__block', 'Miniatur im Wochenbuch: rein dekorativ, Knopf „Woche ansehen“ ist groß.'],
  ['.cal-exam-hint', 'Klassenarbeit im Tageskopf: sichtbar 40 px hoch, die Trefferfläche ist per ::after auf 48 px erweitert (exams.css).'],
];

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

function server() {
  const plan = fixture('week-2026-KW49.r1.json');
  plan.exams.push(
    { id: 'EX-2026-12-02-EN', subject: 'Englisch', date: WED, time: '10:00', title: 'Englisch-Test', topics: ['Farben'], notes: null },
    { id: 'EX-2026-12-01-SU', subject: 'Sachunterricht', date: TUE, time: null, title: 'Sachkundetest', topics: ['Wald'], notes: null },
  );
  return {
    files: {
      'index.json': { schemaVersion: 1, weeks: [{ weekId: '2026-KW49', file: 'weeks/2026-KW49.json', revision: 1, updatedAt: '2026-11-30T06:00:00Z' }] },
      'weeks/2026-KW49.json': plan,
    },
  };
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

const MA = 'paket:2026-KW49:2026-KW49-MA-01';
const DE = 'paket:2026-KW49:2026-KW49-DE-01';

/** Realistische Woche: Import, Schätzungen, Planung, Lernpaket, Vergangenheit fürs Wochenbuch. */
async function prepare(page) {
  const packages = await waitForStore(page, 'assignmentPackages', (l) => l.length >= 3);
  await waitForStore(page, 'exams', (l) => l.length >= 3);
  const byId = new Map(packages.map((p) => [p.id, p]));
  const est = (id, minutes, calendarEventId = null) => ({ ...byId.get(id), plannedMinutes: minutes, estimatedAt: T, calendarEventId, updatedAt: T });
  await seed(page, {
    ...PAST,
    ...SNAPSHOT,
    recurringEvents: [
      series('serie:schule', 'Schule', 'schule', 'exklusiv', [1, 2, 3, 4, 5], '08:00', '13:00'),
      series('serie:hort', 'Hort', 'hort', 'rahmen', [1, 2, 3, 4], '13:00', '16:00'),
    ],
    calendarEvents: [
      ...PAST.calendarEvents,
      event('termin:tanzen', 'Tanzen', 'tanzen', 'exklusiv', WED, '16:30', '17:15'),
      event('paket-ev:ma', 'Mathematik S. 24–27', 'aufgabe', 'aufgabe', WED, '14:00', '14:30', { type: 'assignmentPackage', id: MA }),
      event('paket-ev:de', 'Deutsch S. 18–19', 'aufgabe', 'aufgabe', TUE, '15:00', '15:30', { type: 'assignmentPackage', id: DE }),
    ],
    assignmentPackages: [...PAST.assignmentPackages, est(MA, 30, 'paket-ev:ma'), est(DE, 30, 'paket-ev:de')],
    examLearningPackages: [
      {
        id: 'lern:en-1',
        schemaVersion: 1,
        createdAt: T,
        updatedAt: T,
        examId: 'EX-2026-12-02-EN',
        title: 'Farben üben',
        topics: ['Farben'],
        plannedMinutes: 15,
        estimatedAt: T,
        status: 'offen',
        order: 0,
        calendarEventId: null,
        completedAt: null,
      },
    ],
  });
}

// ------------------------------------------------------------------ Prüfungen
/** Läuft im Browser: sammelt Befunde für `scope` (Selektor oder null = ganze Seite ohne offene Dialoge). */
function auditInPage({ scope, minTouch, exceptions, reduce }) {
  const problems = [];
  const root = scope ? document.querySelector(scope) : document.body;
  if (!root) return [`Bereich ${scope} nicht gefunden`];
  const inOpenDialog = (el) => Boolean(el.closest('dialog[open]'));
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
  };
  const describe = (el) => {
    const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} „${text}“`;
  };
  const exception = (el) => exceptions.find(([sel]) => el.closest(sel));
  const candidates = [...root.querySelectorAll('button, a[href], [role="button"], select, summary, input, textarea, label')].filter(
    (el) => (scope ? true : !inOpenDialog(el)) && visible(el),
  );

  // 1) Touch-Flächen
  for (const el of candidates) {
    if (el.disabled) continue;
    const tag = el.tagName.toLowerCase();
    // Auswahlfelder zählen über ihr Label (das Label ist die Touch-Fläche)
    if (tag === 'input' && (el.type === 'checkbox' || el.type === 'radio')) {
      const label = el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`));
      if (label) continue;
    }
    if (tag === 'input' && el.type === 'file') continue;
    if (tag === 'label' && !el.querySelector('input[type="checkbox"], input[type="radio"]') && !el.htmlFor) continue;
    if (tag === 'label') {
      const control = el.querySelector('input') || document.getElementById(el.htmlFor);
      if (!control || (control.type !== 'checkbox' && control.type !== 'radio')) continue;
    }
    if (exception(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < minTouch - 0.5 || r.width < minTouch - 0.5) problems.push(`klein (${Math.round(r.width)}×${Math.round(r.height)}): ${describe(el)}`);
  }

  // 2) Zugänglicher Name (mit Buchstaben, nicht nur Symbol)
  for (const el of candidates.filter((e) => e.matches('button, a[href], [role="button"]'))) {
    let name = el.getAttribute('aria-label') || '';
    if (!name && el.getAttribute('aria-labelledby')) {
      name = el
        .getAttribute('aria-labelledby')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ');
    }
    if (!name) {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      name = clone.textContent || '';
    }
    if (!name) name = el.getAttribute('title') || el.querySelector('img[alt]')?.getAttribute('alt') || '';
    if (!/\p{L}/u.test(name)) problems.push(`ohne verständlichen Namen: ${describe(el)}`);
  }

  // 3) Horizontaler Überlauf
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) problems.push(`Seite läuft waagerecht über (${doc.scrollWidth} > ${doc.clientWidth})`);
  if (scope) {
    const inner = root.querySelector('.sheet__inner') ?? root;
    if (inner.scrollWidth > inner.clientWidth + 1) problems.push(`Sheet läuft waagerecht über (${inner.scrollWidth} > ${inner.clientWidth})`);
  }
  const scrollsX = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  const vw = window.innerWidth;
  for (const el of root.querySelectorAll('*')) {
    if (!scope && inOpenDialog(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= vw + 1 || !visible(el)) continue;
    if (scrollsX(el)) continue;
    problems.push(`ragt rechts aus dem Bild (${Math.round(r.right)} > ${vw}): ${describe(el)}`);
    break;
  }

  // 4) Bewegung reduziert
  if (reduce) {
    const ms = (v) => Math.max(...v.split(',').map((x) => (x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000)));
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const cs = getComputedStyle(el);
      if (cs.animationName !== 'none' && ms(cs.animationDuration) > 1) problems.push(`Animation trotz reduzierter Bewegung: ${describe(el)} (${cs.animationName})`);
      if (cs.transitionProperty !== 'none' && ms(cs.transitionDuration) > 1) problems.push(`Übergang trotz reduzierter Bewegung: ${describe(el)}`);
      if (problems.length > 40) break;
    }
  }
  return problems;
}

/** CSS-Regeln, die etwas nur bei :hover sichtbar machen (Funktion nur per Maus). */
function hoverOnlyRules() {
  const found = [];
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) walk(rule.cssRules);
      if (!rule.selectorText || !rule.selectorText.includes(':hover')) continue;
      const st = rule.style;
      const reveals =
        (st.display && st.display !== 'none') || st.visibility === 'visible' || (st.opacity && Number(st.opacity) > 0) || st.pointerEvents === 'auto';
      if (reveals) found.push(rule.selectorText);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules);
    } catch {
      // fremde Stylesheets gibt es nicht; ignorieren
    }
  }
  return found;
}

const findings = [];
let currentViewport = '';
let reduce = false;

async function audit(page, label, scope = null) {
  const problems = await page.evaluate(auditInPage, { scope, minTouch: MIN_TOUCH, exceptions: EXCEPTIONS, reduce });
  for (const p of problems) findings.push(`[${currentViewport}] ${label}: ${p}`);
  await checkFocus(page, label, scope);
}

/** Tab-Taste: das fokussierte Element zeigt einen sichtbaren Rahmen. */
async function checkFocus(page, label, scope) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate((scopeSel) => {
    const el = document.activeElement;
    if (!el || el === document.body) return { ok: true, skipped: true };
    if (scopeSel && !el.closest(scopeSel)) return { ok: false, what: 'Fokus verlässt das offene Sheet' };
    const cs = getComputedStyle(el);
    const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
    const ring = cs.boxShadow && cs.boxShadow !== 'none';
    return { ok: outline || ring, what: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}` };
  }, scope);
  if (!info.ok) findings.push(`[${currentViewport}] ${label}: kein sichtbarer Fokus (${info.what})`);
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
  await sleep(150);
}

const dialogSel = (name) => `dialog[data-sheet="${name}"]`;

async function sheetAudit(page, name, label = name) {
  const s = page.locator(dialogSel(name));
  await s.waitFor();
  await sleep(250);
  await audit(page, `Sheet ${label}`, dialogSel(name));
}

async function closeSheet(page, name) {
  const s = page.locator(dialogSel(name));
  if ((await s.count()) === 0) return;
  await page.keyboard.press('Escape');
  await page.waitForFunction((sel) => !document.querySelector(sel), dialogSel(name), { timeout: 4000 }).catch(async () => {
    await s.locator('[data-action="close"], [data-action="cancel"]').first().click();
  });
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
}

// ------------------------------------------------------------------ Ablauf je Ausrichtung
async function sweep(page) {
  const swept = [];
  // Woche
  await openTab(page, 'woche');
  await audit(page, 'Tab Woche');
  swept.push('Woche');
  await page.locator('[data-action="new"]').click();
  await sheetAudit(page, 'create');
  await closeSheet(page, 'create');
  await page.locator('.cal-block[data-block-id="termin:tanzen"]').scrollIntoViewIfNeeded();
  await page.locator('.cal-block[data-block-id="termin:tanzen"]').click();
  await sheetAudit(page, 'entry');
  await closeSheet(page, 'entry');
  await page.locator(`.cal-block[data-package-id="${MA}"]`).scrollIntoViewIfNeeded();
  await page.locator(`.cal-block[data-package-id="${MA}"]`).click();
  await sheetAudit(page, 'package', 'package (Kalender)');
  await closeSheet(page, 'package');
  await page.locator('[data-exam-mark] button').first().scrollIntoViewIfNeeded();
  await page.locator('[data-exam-mark] button').first().click();
  await sheetAudit(page, 'exam-info');
  await closeSheet(page, 'exam-info');
  await page.locator('[data-action="week-review"]').click();
  await sheetAudit(page, 'wochenrueckblick');
  const start = page.locator(`${dialogSel('wochenrueckblick')} [data-action="weekly-reflection-start"]`);
  if ((await start.count()) > 0) {
    await start.click();
    await sleep(200);
    await audit(page, 'Sheet wochenrueckblick (Fragen)', dialogSel('wochenrueckblick'));
  }
  await closeSheet(page, 'wochenrueckblick');
  swept.push('create', 'entry', 'package', 'exam-info', 'wochenrueckblick');

  // Aufgaben
  await openTab(page, 'aufgaben');
  await audit(page, 'Tab Aufgaben');
  swept.push('Aufgaben');
  await page.locator(`.hw-package[data-package-id="${MA}"]`).click();
  await sheetAudit(page, 'package', 'package (Aufgaben)');
  await closeSheet(page, 'package');
  await page.locator('[data-action="manual"]').click();
  await sheetAudit(page, 'manual');
  await closeSheet(page, 'manual');
  swept.push('manual');

  // Arbeiten
  await openTab(page, 'arbeiten');
  await audit(page, 'Tab Arbeiten');
  swept.push('Arbeiten');
  await page.locator('[data-action="new-exam"]').click();
  await sheetAudit(page, 'exam-edit');
  await closeSheet(page, 'exam-edit');
  await page.locator('[data-exam-id="EX-2026-12-02-EN"] [data-action="add-package"]').first().click();
  await sheetAudit(page, 'exam-add');
  await closeSheet(page, 'exam-add');
  await page.locator('[data-exams] [data-package-id="lern:en-1"]').first().click();
  await sheetAudit(page, 'exam-package');
  await closeSheet(page, 'exam-package');
  swept.push('exam-edit', 'exam-add', 'exam-package');
  const reflect = page.locator('[data-exams] [data-action="reflect"]').first();
  if ((await reflect.count()) > 0) {
    await reflect.click();
    await sheetAudit(page, 'exam-reflection');
    await closeSheet(page, 'exam-reflection');
    swept.push('exam-reflection');
  }

  // Heute
  await openTab(page, 'heute');
  await audit(page, 'Tab Heute');
  swept.push('Heute');
  const newTime = page.locator('[data-open-action="new-time"]').first();
  if ((await newTime.count()) > 0) {
    await newTime.click();
    await sheetAudit(page, 'reschedule');
    await closeSheet(page, 'reschedule');
    swept.push('reschedule');
  }
  const reflectDay = page.locator('[data-daily] [data-action="reflect"]').first();
  if ((await reflectDay.count()) > 0) {
    await reflectDay.click();
    await page.locator('[data-daily-reflection]').waitFor();
    await audit(page, 'Tab Heute (Tagesreflexion)');
    swept.push('Tagesreflexion');
  }

  // Ich
  await openTab(page, 'ich');
  await audit(page, 'Tab Ich');
  swept.push('Ich');
  const tiles = await page.locator('[data-tile]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tile')));
  for (const tile of tiles) {
    await page.locator(`[data-tile="${tile}"]`).click();
    await sheetAudit(page, tile);
    swept.push(tile);
    if (tile === 'wochenbuch') {
      await page.locator(`${dialogSel('wochenbuch')} [data-open-week="2026-KW48"]`).click();
      await page.locator(`${dialogSel('wochenbuch')} [data-week-detail="2026-KW48"]`).waitFor();
      await audit(page, 'Sheet wochenbuch (Woche)', dialogSel('wochenbuch'));
      swept.push('wochenbuch-detail');
    }
    if (tile === 'sicherung') {
      await page.locator(`${dialogSel('sicherung')} [data-action="delete-all"]`).click();
      await sheetAudit(page, 'loeschen-1');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog[data-sheet="loeschen-1"]'));
      swept.push('loeschen-1');
    }
    await closeSheet(page, tile);
  }
  return swept;
}

/** Die Prüfungen selbst prüfen: ein absichtlich schlechter Knopf muss auffallen. */
async function selfTest(page) {
  const problems = await page.evaluate(
    ({ audit, minTouch, exceptions }) => {
      const b = document.createElement('button');
      b.textContent = '✕';
      b.style.cssText = 'all:unset;position:absolute;top:0;left:0;width:20px;height:20px;display:block;transition:opacity 2s;';
      const wide = document.createElement('div');
      wide.style.cssText = 'position:absolute;top:0;left:0;width:200vw;height:4px;';
      document.body.append(b, wide);
      // eslint-disable-next-line no-new-func
      const fn = new Function(`return (${audit})`)();
      const out = fn({ scope: null, minTouch, exceptions, reduce: false });
      b.remove();
      wide.remove();
      return out;
    },
    { audit: auditInPage.toString(), minTouch: MIN_TOUCH, exceptions: EXCEPTIONS },
  );
  const text = problems.join('\n');
  assert.match(text, /klein \(20×20\)/, 'Selbsttest: kleine Fläche wird erkannt');
  assert.match(text, /ohne verständlichen Namen/, 'Selbsttest: Knopf ohne Namen wird erkannt');
  assert.match(text, /waagerecht über|ragt rechts/, 'Selbsttest: Überlauf wird erkannt');
}

async function checkSafeAreas(page, cdp) {
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 24, bottom: 34, left: 0, right: 0 } });
  await sleep(200);
  const r = await page.evaluate(() => {
    const nav = document.querySelector('.tabbar').getBoundingClientRect();
    const app = document.querySelector('.app').getBoundingClientRect();
    return { navBottom: nav.bottom, appTop: app.top, h: window.innerHeight, scrollH: document.documentElement.scrollHeight };
  });
  if (r.navBottom > r.h - 34 + 0.5) findings.push(`[${currentViewport}] Safe-Area: Navigation liegt unter dem Home-Indikator (${r.navBottom} > ${r.h - 34})`);
  if (r.appTop < 24 - 0.5) findings.push(`[${currentViewport}] Safe-Area: Inhalt beginnt unter der Statusleiste (${r.appTop})`);
  if (r.scrollH > r.h + 1) findings.push(`[${currentViewport}] Safe-Area: Seite scrollt als Ganzes (${r.scrollH} > ${r.h})`);
  // Ein Sheet hält unten Abstand zum Home-Indikator
  await page.locator('[data-tile="einstellungen"]').click();
  await page.locator(dialogSel('einstellungen')).waitFor();
  const pad = await page.evaluate(() => {
    const inner = document.querySelector('dialog[data-sheet="einstellungen"] .sheet__inner');
    return parseFloat(getComputedStyle(inner).paddingBottom);
  });
  if (pad < 34) findings.push(`[${currentViewport}] Safe-Area: Sheet-Inhalt ohne Abstand zum Home-Indikator (padding-bottom ${pad}px)`);
  await closeSheet(page, 'einstellungen');
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } });
}

export async function runA11yTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  const origin = new URL(baseUrl).origin;
  let failed = 0;
  let ran = 0;
  try {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      ran++;
      currentViewport = vpName;
      reduce = vpName === 'hochkant';
      findings.length = 0;
      const requests = [];
      const foreign = [];
      const label = `[${vpName} ${viewport.width}x${viewport.height}] Zugänglichkeit/Touch auf allen Tabs und Sheets${reduce ? ' (reduzierte Bewegung)' : ''}; nur eigene Anfragen (20)`;
      const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport, {
        data: server(),
        reducedMotion: reduce ? 'reduce' : 'no-preference',
        onContext: async (ctx) => {
          ctx.on('request', (r) => requests.push(r.url()));
          // Alles, was nicht zur eigenen Adresse gehört, wird mitgeschrieben und abgebrochen.
          await ctx.route(
            (url) => !url.href.startsWith(`${origin}/`),
            (route) => {
              foreign.push(route.request().url());
              return route.abort('blockedbyclient');
            },
          );
        },
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await prepare(page);
        await selfTest(page);
        const hover = await page.evaluate(hoverOnlyRules);
        for (const sel of hover) findings.push(`[${vpName}] nur per Hover sichtbar: ${sel}`);
        // Gegenprobe: ohne reduzierte Bewegung gibt es Übergänge – mit „reduce“ keine (sonst wäre die Prüfung leer).
        const moving = await page.evaluate(
          () =>
            [...document.querySelectorAll('*')].filter((el) => {
              const cs = getComputedStyle(el);
              return cs.transitionProperty !== 'none' && cs.transitionDuration.split(',').some((d) => parseFloat(d) * (d.trim().endsWith('ms') ? 1 : 1000) > 1);
            }).length,
        );
        if (reduce) assert.equal(moving, 0, 'mit reduzierter Bewegung keine Übergänge');
        else assert.ok(moving > 0, 'Gegenprobe: ohne reduzierte Bewegung gibt es Übergänge');
        const swept = await sweep(page);
        await checkSafeAreas(page, cdp);
        // Fall 20: nur eigene Pfade; App-Dateien oder data/
        const own = `${origin}/eigenwaerts/`;
        const bad = requests.filter((u) => !u.startsWith(own) && !u.startsWith('data:') && !u.startsWith('blob:'));
        assert.deepEqual([...foreign, ...bad], [], 'keine Anfragen an fremde Hosts oder außerhalb von /eigenwaerts/');
        const kinds = requests
          .filter((u) => u.startsWith(own))
          .map((u) => new URL(u).pathname.slice('/eigenwaerts/'.length))
          .filter((p) => !/^(|index\.html|assets\/.+|fonts\/.+\.woff2|icons\/.+\.png|manifest\.webmanifest|data\/.+\.json)$/.test(p));
        assert.deepEqual(kinds, [], 'nur App-Dateien und data/*.json');
        assert.ok(swept.length >= 25, `zu wenige Bereiche geprüft: ${swept.join(', ')}`);
        assert.deepEqual(errors, [], 'keine Fehler in der Seite');
        if (findings.length) throw new Error(`${findings.length} Befund(e):\n    ${findings.join('\n    ')}`);
        console.log(`✓ ${label}\n  geprüft: ${swept.join(', ')}\n  Anfragen: ${requests.length}, alle unter /eigenwaerts/ (App-Dateien und data/)`);
      } catch (error) {
        failed++;
        console.log(`✗ ${label}\n  ${error instanceof Error ? error.message : String(error)}`);
        await page.screenshot({ path: path.join(resultsDir, `a11y-${vpName}.png`) }).catch(() => undefined);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${ran} Zugänglichkeits-Browser-Tests bestanden.` : `\n${failed} Zugänglichkeits-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
