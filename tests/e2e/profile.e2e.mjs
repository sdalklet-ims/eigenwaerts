// Browser-Tests der Kennenlernreise und des Tabs „Ich“ (Phase 4) mit Touch-Emulation (Chromium).
// Alles Fantasiedaten (Namen wie „Lumi“ sind erfunden). Testbilder werden im Browser per Canvas
// erzeugt. Hinweis: Chromium-Emulation ersetzt keinen Test auf echtem iPad-Safari
// (Datei-/Kamera-Auswahl, Teilen-Menü, Download, Bildschirmtastatur).

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DONE_PROFILE, VIEWPORTS, WEEK_SEED, chromium, newTouchPage, readStore, seed, sleep } from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, '../../test-results');
const shotsDir = process.env.E2E_SHOTS ?? null;
const fixture = (name) => JSON.parse(readFileSync(path.resolve(here, '../fixtures', name), 'utf8'));

const LILAC = 'rgb(222, 213, 235)';
const BUTTER = 'rgb(242, 227, 182)';
const ONB = '[data-onboarding]';

const tests = [];
const test = (name, fn, options = {}) => tests.push({ name, fn, options });

let shotPrefix = '';
async function shot(page, name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await sleep(350); // kurze Einblend-Animationen abwarten
  await page.screenshot({ path: path.join(shotsDir, `${shotPrefix}-${name}.png`), fullPage: false });
}

function kw49Server() {
  return {
    files: {
      'index.json': { schemaVersion: 1, weeks: [{ weekId: '2026-KW49', file: 'weeks/2026-KW49.json', revision: 1, updatedAt: '2026-12-01T08:00:00Z' }] },
      'weeks/2026-KW49.json': fixture('week-2026-KW49.r1.json'),
    },
  };
}

/** Wartet (in Node gepollt), bis ein Store die Bedingung erfuellt. */
async function waitForStore(page, store, predicate, timeoutMs = 10000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await readStore(page, store);
    if (predicate(value)) return value;
    if (Date.now() > until) throw new Error(`Zeitüberschreitung beim Warten auf ${store}`);
    await sleep(100);
  }
}

const greet = (page) => page.locator('[data-greeting] .greeting__text').first();

async function phase(page, value) {
  await page.waitForSelector(`${ONB}[data-phase="${value}"]`);
}

async function waitSaved(page) {
  await sleep(120);
  await page.waitForSelector(`${ONB}[data-save-state="saved"]`);
}

const nextBtn = (page) => page.locator('.onb-shell__actions .onb-btn--primary');

/** Option (Radio/Checkbox im Label) per Beschriftung antippen. */
async function pick(scope, text) {
  await scope.locator('label', { hasText: text }).first().click();
}

async function openTab(page, id) {
  await page.locator(`.tabbar__item[data-tab="${id}"]`).click();
  if (id === 'woche') await page.waitForSelector('.planner__grid[data-status="ready"]');
  if (id === 'ich') await page.waitForSelector('.me[data-status="ready"]');
}

async function openTile(page, id) {
  await openTab(page, 'ich');
  await page.locator(`[data-tile="${id}"]`).click();
  const sheet = page.locator(`dialog[data-sheet="${id}"]`);
  await sheet.waitFor();
  return sheet;
}

async function accent(page) {
  return page.evaluate(() => ({
    var: document.documentElement.style.getPropertyValue('--accent').trim(),
    tab: getComputedStyle(document.querySelector('.tabbar__item[aria-current="page"]')).backgroundColor,
  }));
}

/** Testbild (PNG) im Browser erzeugen: buntes Fantasie-Muster, kein Foto. */
async function makePng(browser, width, height) {
  const page = await browser.newPage();
  const b64 = await page.evaluate(
    ({ width, height }) => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#CFDFEE';
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = ['#D5E2CA', '#F2E3B6', '#EAD1D7', '#343D38'][i % 4];
        ctx.beginPath();
        ctx.arc((i * 97) % width, (i * 53) % height, 30 + (i % 5) * 12, 0, Math.PI * 2);
        ctx.fill();
      }
      return c.toDataURL('image/png').split(',')[1];
    },
    { width, height },
  );
  await page.close();
  return Buffer.from(b64, 'base64');
}

let BIG_PNG = null;

async function imageSize(page, src) {
  return page.evaluate(
    (s) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.src = s;
      }),
    src,
  );
}

// --------------------------------------------------------------------------
test(
  'Kennenlernreise komplett: Name, Interessen, Fächer, Lernfragen, Farbe, Avatar (a)',
  async ({ page }) => {
    await phase(page, 'welcome');
    await shot(page, '00-willkommen');
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await phase(page, 'kennenlernen');
    // kein Autofokus im Namensfeld (iPad-Tastatur soll nicht sofort aufgehen)
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'INPUT');
    await page.locator('.onb-field input').fill('Lumi');
    await pick(page.locator('fieldset.onb-number').nth(0), '8');
    await pick(page.locator('fieldset.onb-number').nth(1), '3');
    await shot(page, '01-kennenlernen');
    await nextBtn(page).click();

    await phase(page, 'interessen');
    await pick(page, 'Malen');
    await pick(page, 'Tiere');
    await page.locator('.onb-add input').fill('Schwimmen');
    await page.locator('.onb-add button[type="submit"]').click();
    await shot(page, '02-interessen');
    await nextBtn(page).click();

    await phase(page, 'faecher');
    await pick(page.locator('.onb-chip-list'), 'Mathe');
    await pick(page.locator('.onb-chip-list'), 'Deutsch');
    await page.locator('.onb-add input').fill('Schach');
    await page.locator('.onb-add button[type="submit"]').click();
    const mathe = page.locator('.onb-subject', { has: page.locator('h3', { hasText: 'Mathe' }) });
    await pick(mathe, 'Mag ich sehr gerne');
    await shot(page, '03-faecher');
    await nextBtn(page).click();

    await phase(page, 'lernen');
    await pick(page.locator('[data-question="hausaufgaben-gern"]'), 'Ja, gerne');
    await pick(page.locator('[data-question="alleine-arbeiten"]'), 'Meistens alleine');
    await shot(page, '04-lernen');
    await nextBtn(page).click();

    await phase(page, 'gestaltung');
    await pick(page.locator('.onb-swatches').first(), 'Flieder');
    // Lieblingsfarbe wirkt schon als Vorschau
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--accent').trim()), 'var(--color-lilac)');
    await pick(page.locator('.onb-avatar-grid'), 'Eule');
    await shot(page, '05-gestaltung');
    await nextBtn(page).click();

    await phase(page, 'done');
    await shot(page, '06-fertig');
    assert.match(await page.locator('.onb-done__title').innerText(), /Fertig, Lumi!/);
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await page.waitForSelector('.planner__grid[data-status="ready"]');

    assert.equal(await greet(page).innerText(), 'Hallo, Lumi! Das ist deine Woche.');
    const a = await accent(page);
    assert.equal(a.var, 'var(--color-lilac)');
    assert.equal(a.tab, LILAC);
    await shot(page, '07-woche');

    const profile = await readStore(page, 'profile', 'profil');
    assert.equal(profile.firstName, 'Lumi');
    assert.equal(profile.age, 8);
    assert.equal(profile.grade, 3);
    assert.equal(profile.avatar, 'eule');
    assert.deepEqual(profile.interests, ['Malen', 'Tiere', 'Schwimmen']);
    const subjects = await readStore(page, 'subjects');
    assert.deepEqual(subjects.map((s) => s.name).sort(), ['Deutsch', 'Mathe', 'Schach']);
    const snaps = await readStore(page, 'learningProfiles');
    assert.equal(snaps.length, 1);
    assert.deepEqual(snaps[0].assessments.map((x) => [x.dimension, x.value]), [['hausaufgaben-gern', 5], ['alleine-arbeiten', 5]]);
    assert.equal(snaps[0].subjectAssessments.length, 1);
    const settings = await readStore(page, 'settings', 'einstellungen');
    assert.equal(settings.accentColor, '--color-lilac');
    assert.equal(settings.onboardingDraft, null);

    await page.reload();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    assert.equal((await accent(page)).tab, LILAC, 'Akzentfarbe auch nach dem Neuladen');
    await openTab(page, 'aufgaben');
    assert.equal(await greet(page).innerText(), 'Hallo, Lumi! Das sind deine Aufgaben.');
  },
  { onboarding: 'show' },
);

test(
  'Überspringen ohne Namen: freundlicher Hinweis, „Alles überspringen“ geht trotzdem (b)',
  async ({ page }) => {
    await phase(page, 'welcome');
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await phase(page, 'kennenlernen');
    await nextBtn(page).click();
    assert.match(await page.locator('[data-notice]').innerText(), /Wie darf ich dich nennen\?/);
    await shot(page, '10-ohne-namen');
    await page.getByRole('button', { name: 'Später' }).click();
    await phase(page, 'interessen');
    await page.locator('[data-action="skip-all"]').click();
    await phase(page, 'done');
    assert.equal(await page.locator('.onb-done__title').innerText(), 'Fertig! Das ist deine Woche.');
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    const text = await greet(page).innerText();
    assert.equal(text, 'Hallo! Das ist deine Woche.');
    assert.doesNotMatch(await page.locator('body').innerText(), /undefined|null|\{|\}/);
    const profile = await readStore(page, 'profile', 'profil');
    assert.equal(profile.firstName, '');
    assert.ok(profile.onboardingCompletedAt);
    assert.equal((await readStore(page, 'learningProfiles')).length, 0, 'nichts beantwortet → kein Schnappschuss');
    await openTab(page, 'ich');
    assert.equal(await page.locator('.me__title').innerText(), 'Hallo! Das ist deine Seite.');
  },
  { onboarding: 'show' },
);

test(
  'Abbruch mitten drin: Neuladen setzt am selben Schritt fort (c)',
  async ({ page }) => {
    await phase(page, 'welcome');
    await page.locator('[data-action="skip-all"]').waitFor();
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await phase(page, 'kennenlernen');
    await page.locator('.onb-field input').fill('Pim');
    await nextBtn(page).click();
    await phase(page, 'interessen');
    await pick(page, 'Lesen');
    await waitSaved(page);
    await page.reload();
    await phase(page, 'interessen');
    assert.match(await page.locator('.onb-resumed').innerText(), /Hallo, Pim! Schön, dass du wieder da bist\./);
    assert.ok(await page.locator('.onb-chip', { hasText: 'Lesen' }).locator('input').isChecked());
    await shot(page, '20-fortsetzen');
    await page.locator('.onb-shell__actions .onb-btn--quiet').click(); // Zurück
    await phase(page, 'kennenlernen');
    assert.equal(await page.locator('.onb-field input').inputValue(), 'Pim');
    await page.locator('[data-action="skip-all"]').click();
    await phase(page, 'done');
    await waitSaved(page);
    await page.reload();
    await phase(page, 'done'); // auch die Abschlusskarte bleibt erhalten
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    assert.equal(await greet(page).innerText(), 'Hallo, Pim! Das ist deine Woche.');
    assert.deepEqual((await readStore(page, 'profile', 'profil')).interests, ['Lesen']);
  },
  { onboarding: 'show' },
);

test(
  'Vorhandene KW49-Aufgaben: „Mathe“ erzeugt kein Doppel-Fach (d)',
  async ({ page }) => {
    // Stand wie nach Phase 3: Fach aus dem Wochenplan-Import heißt „Mathematik“.
    const T = '2026-11-01T10:00:00.000Z';
    await seed(
      page,
      { subjects: [{ id: 'fach:alt-ma', schemaVersion: 1, createdAt: T, updatedAt: T, name: 'Mathematik', shortName: 'MA', color: '--color-sky', icon: null, importNames: ['Mathematik'], archived: false }] },
      { waitFor: `${ONB}[data-phase="welcome"]` },
    );
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await page.locator('.onb-field input').fill('Kim');
    await nextBtn(page).click();
    await nextBtn(page).click();
    await phase(page, 'faecher');
    // „Mathe“ ist schon ausgewählt (passt zu „Mathematik“)
    assert.ok(await page.locator('.onb-chip', { hasText: 'Mathe' }).locator('input').isChecked());
    await page.locator('.onb-add input').fill('Mathematik');
    await page.locator('.onb-add button[type="submit"]').click();
    assert.match(await page.locator('[data-notice]').innerText(), /schon dabei/);
    await page.locator('[data-action="skip-all"]').click();
    await phase(page, 'done');
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await page.waitForSelector('.planner__grid[data-status="ready"]');
    // stille Update-Prüfung importiert KW49 (drei Mathematik-Aufgaben)
    await waitForStore(page, 'assignments', (all) => all.length >= 3);
    const subjects = await readStore(page, 'subjects');
    const math = subjects.filter((s) => /^mathe/i.test(s.name) || s.importNames.some((n) => /^mathe/i.test(n)));
    assert.equal(math.length, 1, `genau ein Mathe-Fach: ${JSON.stringify(subjects.map((s) => s.name))}`);
    assert.equal(math[0].id, 'fach:alt-ma');
    assert.equal(math[0].name, 'Mathematik', 'vorhandenes Fach behält seinen Namen');
    assert.ok(math[0].importNames.includes('Mathe'));
    await openTab(page, 'aufgaben');
    await page.waitForSelector('.hw-screen[data-status="ready"]');
    await page.locator('.hw-screen', { hasText: 'Mathematik' }).first().waitFor();
    const headings = await page.locator('.hw-screen').innerText();
    assert.equal((headings.match(/Mathematik/g) ?? []).length >= 1, true);
    assert.equal(/\bMathe\b(?!matik)/.test(headings), false, 'keine zweite Gruppe „Mathe“');
  },
  { onboarding: 'show', data: kw49Server() },
);

test('Einstellungen: Tageszeiten wirken im Kalender, ungültige Eingabe freundlich abgelehnt (e)', async ({ page }) => {
  const sheet = await openTile(page, 'einstellungen');
  await shot(page, '30-einstellungen');
  await sheet.locator('[data-select="tag-beginn"]').selectOption('480');
  await sheet.locator('[data-select="tag-ende"]').selectOption('1080');
  await sheet.locator('[data-minutes="45"]').click();
  await sheet.locator('[data-action="save"]').click();
  await sheet.locator('[role="status"]', { hasText: 'Gespeichert' }).waitFor();
  // ungültig: weniger als 4 Stunden
  await sheet.locator('[data-select="tag-ende"]').selectOption('600');
  await sheet.locator('[data-action="save"]').click();
  const alert = sheet.locator('[role="alert"]');
  await alert.waitFor();
  assert.match(await alert.innerText(), /mindestens 4 Stunden/);
  await shot(page, '31-einstellungen-hinweis');
  const stored = await readStore(page, 'settings', 'einstellungen');
  assert.deepEqual([stored.dayStart, stored.dayEnd, stored.defaultPackageMinutes], ['08:00', '18:00', 45]);
  await sheet.locator('[data-action="close"]').click();

  await openTab(page, 'woche');
  const labels = await page.locator('.cal-axis__label').allInnerTexts();
  assert.equal(labels[0], '08:00');
  assert.equal(labels[labels.length - 1], '18:00');
  // neue Lernzeit dauert jetzt 45 Minuten
  await page.locator('[data-action="new"]').click();
  const create = page.locator('[data-sheet="create"]');
  await create.waitFor();
  await create.locator('input').first().fill('Lesen üben');
  await create.locator('[data-action="create"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-sheet]'));
  const ev = (await readStore(page, 'calendarEvents')).find((e) => e.title === 'Lesen üben');
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  assert.equal(mins(ev.endTime) - mins(ev.startTime), 45);
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  assert.equal((await page.locator('.cal-axis__label').allInnerTexts())[0], '08:00', 'auch nach dem Neuladen');
});

test('Profilbild setzen: verkleinert, gespeichert, nach Neuladen sichtbar (f)', async ({ page }) => {
  const sheet = await openTile(page, 'profil');
  await shot(page, '40-profil');
  // ungültige Datei wird freundlich abgelehnt
  await sheet.locator('[data-photo-input]').setInputFiles({ name: 'kaputt.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') });
  await sheet.locator('[role="alert"]').waitFor();
  assert.match(await sheet.locator('[role="alert"]').innerText(), /konnte ich nicht öffnen/);
  await sheet.locator('[data-photo-input]').setInputFiles({ name: 'muster.png', mimeType: 'image/png', buffer: BIG_PNG });
  await sheet.locator('.onb-photo img').waitFor();
  await waitForStore(page, 'profile', (all) => Boolean(all.find((p) => p.id === 'profil')?.avatarImage));
  const stored = (await readStore(page, 'profile', 'profil')).avatarImage;
  assert.match(stored, /^data:image\/jpeg;base64,/);
  assert.ok(stored.length < 150000, `klein genug (${stored.length})`);
  assert.deepEqual(await imageSize(page, stored), { w: 256, h: 192 });
  assert.equal(await sheet.locator('[role="alert"]').count(), 0, 'Fehlermeldung ist weg');
  await shot(page, '41-profil-bild');
  await sheet.locator('[data-action="close"]').click();
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  assert.equal(await page.locator('[data-greeting] img').getAttribute('src'), stored);
  assert.equal(await page.locator('.tabbar__avatar img').getAttribute('src'), stored);
  await openTab(page, 'ich');
  assert.equal(await page.locator('.me__head img').getAttribute('src'), stored);
  await shot(page, '42-ich-mit-bild');
});

test(
  'Datensicherung: speichern, alles löschen (zweistufig), zurückholen – alles wieder da (g)',
  async ({ page, viewport }) => {
    const img = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#EAD1D7';
      x.fillRect(0, 0, 64, 64);
      return c.toDataURL('image/jpeg', 0.8);
    });
    await seed(page, { ...WEEK_SEED, profile: [{ ...DONE_PROFILE, firstName: 'Lumi', avatarImage: img }] });
    const sheet = await openTile(page, 'sicherung');
    assert.match(await sheet.locator('[data-last-backup]').innerText(), /noch keine Sicherung/);
    await shot(page, '50-sicherung');
    const [download] = await Promise.all([page.waitForEvent('download'), sheet.locator('[data-action="export"]').click()]);
    assert.equal(download.suggestedFilename(), 'eigenwaerts-sicherung-2026-12-02.json');
    const file = path.join(os.tmpdir(), `ew-backup-${viewport}-${Date.now()}.json`);
    await download.saveAs(file);
    const backup = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(backup.format, 'eigenwaerts-backup');
    assert.equal(backup.stores.profile[0].avatarImage, img, 'Profilbild ist in der Sicherung');
    await sheet.locator('[data-last-backup]', { hasText: 'Zuletzt gesichert am 2. Dezember 2026.' }).waitFor();

    // kaputte Datei: freundliche Meldung, nichts passiert
    const bad = path.join(os.tmpdir(), `ew-bad-${viewport}.json`);
    writeFileSync(bad, '{"format":"etwas anderes"}');
    await sheet.locator('[data-backup-input]').setInputFiles(bad);
    await sheet.locator('[data-backup-message]').waitFor();
    assert.match(await sheet.locator('[data-backup-message]').innerText(), /kann ich nicht zurückholen/);

    // alles löschen: zwei Stufen
    await sheet.locator('[data-action="delete-all"]').click();
    const d1 = page.locator('dialog[data-sheet="loeschen-1"]');
    await d1.waitFor();
    await shot(page, '51-loeschen-1');
    await d1.locator('[data-action="delete-next"]').click();
    const d2 = page.locator('dialog[data-sheet="loeschen-2"]');
    await d2.waitFor();
    assert.ok(await d2.locator('[data-action="delete-confirm"]').isDisabled(), 'erst nach dem Wort');
    await d2.locator('[data-delete-word]').fill('löschen');
    await shot(page, '52-loeschen-2');
    await d2.locator('[data-action="delete-confirm"]').click();
    await page.waitForSelector(`${ONB}[data-phase="welcome"]`);
    assert.equal((await readStore(page, 'calendarEvents')).length, 0);
    assert.equal(await readStore(page, 'profile', 'profil'), undefined);

    // neues iPad: Sicherung schon vor der Kennenlernreise zurückholen
    await page.locator('[data-action="restore-backup"]').click();
    const restore = page.locator('dialog[data-sheet="sicherung"]');
    await restore.waitFor();
    assert.equal(await restore.locator('[data-action="delete-all"]').count(), 0);
    await restore.locator('[data-backup-input]').setInputFiles(file);
    const confirm = page.locator('dialog[data-sheet="sicherung-zurueck"]');
    await confirm.waitFor();
    assert.match(await confirm.innerText(), /wird durch den Stand aus der Datei ersetzt/);
    await shot(page, '53-zurueckholen-frage');
    await confirm.locator('[data-action="confirm-import"]').click();
    await page.waitForSelector('.planner__grid[data-status="ready"]', { timeout: 10000 });
    assert.equal(await greet(page).innerText(), 'Hallo, Lumi! Das ist deine Woche.');
    assert.equal(await page.locator('[data-greeting] img').getAttribute('src'), img, 'Profilbild ist wieder da');
    assert.equal((await readStore(page, 'calendarEvents')).length, WEEK_SEED.calendarEvents.length);
    assert.equal((await readStore(page, 'recurringEvents')).length, WEEK_SEED.recurringEvents.length);
    assert.equal((await readStore(page, 'settings', 'einstellungen'))?.lastBackupAt ?? null, null, 'Stand der Datei (vor dem Sichern)');
  },
  { acceptDownloads: true },
);

test('Lernprofil: zweiter Schnappschuss, neutrale Gegenüberstellung (h)', async ({ page }) => {
  const T = '2026-11-01T10:00:00.000Z';
  await seed(page, {
    learningProfiles: [
      {
        id: 'lernprofil:onboarding',
        schemaVersion: 1,
        createdAt: T,
        updatedAt: T,
        date: '2026-11-01',
        assessments: [
          { dimension: 'hausaufgaben-gern', value: 3 },
          { dimension: 'dranbleiben', value: 1 },
        ],
        subjectAssessments: [],
        note: null,
      },
    ],
  });
  const sheet = await openTile(page, 'lernprofil');
  await sheet.locator('[data-history]').waitFor();
  assert.match(await sheet.innerText(), /1\. November 2026 · beim Kennenlernen/);
  await sheet.locator('[data-action="ask-again"]').click();
  await pick(sheet.locator('[data-question="hausaufgaben-gern"]'), 'Ja, gerne');
  await pick(sheet.locator('[data-question="anfangen"]'), 'Meistens schon');
  await shot(page, '60-lernprofil-fragen');
  await sheet.locator('[data-action="save"]').click();
  const compare = sheet.locator('[data-compare]');
  await compare.waitFor();
  await shot(page, '61-lernprofil-vergleich');
  const snaps = await readStore(page, 'learningProfiles');
  assert.equal(snaps.length, 2, 'alter Schnappschuss bleibt');
  const fresh = snaps.find((s) => s.id !== 'lernprofil:onboarding');
  assert.equal(fresh.date, '2026-12-02');
  assert.deepEqual(fresh.assessments.map((a) => [a.dimension, a.value]), [['hausaufgaben-gern', 5], ['anfangen', 5]], 'nur beantwortete Fragen');
  const row = (dim) => compare.locator(`[data-dimension="${dim}"]`);
  assert.match(await row('hausaufgaben-gern').innerText(), /Damals \(1\. November 2026\)\s*😐 Mal so, mal so[\s\S]*Jetzt \(2\. Dezember 2026\)\s*😊 Ja, gerne[\s\S]*Andere Antwort als damals/);
  assert.match(await row('dranbleiben').innerText(), /nicht beantwortet/);
  const text = await compare.innerText();
  assert.match(text, /kann sich ändern/);
  assert.match(text, /sagt nichts darüber, was du kannst/);
  assert.doesNotMatch(text, /besser|schlechter|verbessert|toll|super|Fortschritt|Punkte/i);
});

test('Akzentfarbe wechselt live und bleibt nach dem Neuladen (i)', async ({ page }) => {
  assert.equal((await accent(page)).var, 'var(--color-sage)');
  const sheet = await openTile(page, 'personalisierung');
  await pick(sheet.locator('.onb-swatches').first(), 'Buttergelb');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--accent').trim() === 'var(--color-butter)');
  assert.equal((await accent(page)).tab, BUTTER, 'aktiver Tab sofort in der neuen Farbe');
  await shot(page, '70-personalisierung');
  await sheet.locator('[data-action="close"]').click();
  await page.reload();
  await page.waitForSelector('.planner__grid[data-status="ready"]');
  assert.equal((await accent(page)).tab, BUTTER);
  await openTab(page, 'ich');
  await shot(page, '71-ich');
});

test(
  'Fächer: ergänzen, Farbe ändern, Fach mit Aufgaben nicht löschen, ausblenden und zurückholen',
  async ({ page }) => {
    // Woche KW49 wird still importiert → Fach „Mathematik“ hat Aufgaben
    await waitForStore(page, 'subjects', (all) => all.length >= 2);
    const sheet = await openTile(page, 'personalisierung');
    const ma = sheet.locator('.me-subject[data-subject="Mathematik"]');
    await ma.locator('[data-action="delete"]').click();
    assert.match(await ma.locator('[role="alert"]').innerText(), /Zu diesem Fach gibt es Aufgaben/);
    await shot(page, '72-fach-nicht-loeschen');
    await ma.getByRole('button', { name: 'Ja, ausblenden' }).click();
    const archived = sheet.locator('.me-subject--archived[data-subject="Mathematik"]');
    await archived.waitFor();
    await archived.locator('[data-action="restore"]').click();
    await sheet.locator('.me-subject:not(.me-subject--archived)[data-subject="Mathematik"]').waitFor();
    await sheet.locator('.onb-add input').fill('Werken');
    await sheet.locator('.onb-add button[type="submit"]').click();
    const werken = sheet.locator('.me-subject[data-subject="Werken"]');
    await werken.waitFor();
    await pick(werken, 'Flieder');
    await waitForStore(page, 'subjects', (all) => all.find((s) => s.name === 'Werken')?.color === '--color-lilac');
    // ohne Aufgaben darf es weg
    await werken.locator('[data-action="delete"]').click();
    await werken.waitFor({ state: 'detached' });
    assert.equal((await readStore(page, 'subjects')).some((s) => s.name === 'Werken'), false);
  },
  { data: kw49Server() },
);

test('Ich-Tab: alle Kacheln öffnen, Platzhalter ehrlich, Touch-Ziele groß genug', async ({ page }) => {
  await openTab(page, 'ich');
  await shot(page, '80-ich');
  const sizes = await page.locator('.me-tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  assert.equal(sizes.length, 7);
  assert.ok(sizes.every((h) => h >= 48));
  for (const id of ['wochenbuch', 'entdeckungen']) {
    await page.locator(`[data-tile="${id}"]`).click();
    const s = page.locator(`dialog[data-sheet="${id}"]`);
    await s.waitFor();
    assert.match(await s.innerText(), /späteren Version/);
    await shot(page, `81-${id}`);
    await s.locator('[data-action="close"]').click();
    await s.waitFor({ state: 'detached' });
  }
  for (const id of ['profil', 'personalisierung', 'lernprofil', 'sicherung', 'einstellungen']) {
    await page.locator(`[data-tile="${id}"]`).click();
    const s = page.locator(`dialog[data-sheet="${id}"]`);
    await s.waitFor();
    // alle Knöpfe im Sheet sind mindestens 44 px hoch (Touch)
    const small = await s.locator('button:visible').evaluateAll((els) =>
      els.map((e) => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect().height]).filter(([, h]) => h < 44),
    );
    assert.deepEqual(small, [], `kleine Knöpfe in ${id}`);
    await shot(page, `82-sheet-${id}`);
    await s.locator('[data-action="close"]').click();
    await s.waitFor({ state: 'detached' });
  }
});

// --------------------------------------------------------------------------
export async function runProfileTests(baseUrl) {
  mkdirSync(resultsDir, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  try {
    BIG_PNG = await makePng(browser, 1200, 900);
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const t of tests) {
        const label = `[${vpName} ${viewport.width}x${viewport.height}] ${t.name}`;
        shotPrefix = `${vpName}`;
        const { context, page, cdp } = await newTouchPage(browser, baseUrl, viewport, {
          data: t.options.data ?? null,
          onboarding: t.options.onboarding ?? 'done',
          acceptDownloads: Boolean(t.options.acceptDownloads),
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        try {
          await t.fn({ page, cdp, context, viewport: vpName });
          assert.deepEqual(errors, [], 'keine Fehler in der Seite');
          console.log(`✓ ${label}`);
        } catch (error) {
          failed++;
          console.log(`✗ ${label}\n  ${error instanceof Error ? error.stack : String(error)}`);
          const file = path.join(resultsDir, `profile-${vpName}-${t.name.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed === 0 ? `\nAlle ${tests.length * 2} Profil-Browser-Tests bestanden.` : `\n${failed} Profil-Browser-Test(s) fehlgeschlagen.`);
  return failed;
}
