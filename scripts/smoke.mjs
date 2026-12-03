// Smoke-Test des gebauten Projekts unter dem GitHub-Pages-Unterpfad /eigenwaerts/.
// Aufruf: npm run build && npm run smoke   (ohne Browser, laeuft auch in GitHub Actions)
//
// Prueft:
// - alle Pfade sind unter /eigenwaerts/ erreichbar: index.html, Assets aus index.html,
//   Service Worker + Workbox, Manifest + Icons, apple-touch-icon, Schriften aus dem CSS,
//   data/index.json und alle dort genannten Wochenplaene, alle Precache-Eintraege;
// - index.html und Manifest verwenden nur eigene Pfade (scope/start_url = Unterpfad);
// - der Precache enthaelt die App-Shell, aber nie data/ (NetworkFirst fuer data/);
// - im Build stehen keine Adressen fremder Dienste ausser bekannten Kennungen
//   (XML-Namensraeume, JSON-Schema-IDs, Lizenz-/Fehlertexte), die nie abgerufen werden.

import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(root, process.env.SMOKE_DIST ?? 'dist');
const PORT = Number(process.env.SMOKE_PORT ?? 4182);
const BASE_PATH = '/eigenwaerts/';
const ORIGIN = `http://127.0.0.1:${PORT}`;
const BASE = `${ORIGIN}${BASE_PATH}`;

/** Bekannte Zeichenketten im Build, die wie Adressen aussehen, aber nie abgerufen werden. */
const ALLOWED_URL_PREFIXES = [
  'http://www.w3.org/', // SVG/XLink/XML/MathML-Namensraeume (React)
  'http://json-schema.org/', // $schema-Kennungen (ajv)
  'https://json-schema.org/',
  'https://eigenwaerts.local/schemas/', // eigene $id der Wochenplan-Schemata (kein echter Host)
  'https://raw.githubusercontent.com/ajv-validator/ajv/', // $id des ajv-$data-Metaschemas (nur Kennung)
  'https://react.dev/errors/', // Text in React-Fehlermeldungen
  'https://bit.ly/wb-precache', // Text in einer Workbox-Fehlermeldung
  'https://github.com/googlefonts/nunito', // Lizenztext (fonts/OFL-Nunito.txt)
  'http://scripts.sil.org/OFL', // Lizenztext
  'https://openfontlicense.org', // Lizenztext
];

const problems = [];
const checked = [];
const fail = (msg) => problems.push(msg);

async function waitForServer(url, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // noch nicht bereit
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`vite preview antwortet nicht unter ${url}`);
}

async function get(relOrAbs, expectType) {
  const url = new URL(relOrAbs, BASE).href;
  if (!url.startsWith(BASE)) {
    fail(`Pfad außerhalb von ${BASE_PATH}: ${relOrAbs}`);
    return null;
  }
  const res = await fetch(url);
  checked.push(`${res.status} ${url.slice(ORIGIN.length)}`);
  if (!res.ok) {
    fail(`${res.status} für ${url.slice(ORIGIN.length)}`);
    return null;
  }
  const type = res.headers.get('content-type') ?? '';
  // vite preview (und manche Hoster) liefern fuer fehlende Dateien index.html mit 200 aus –
  // deshalb den Typ immer pruefen (aus der Endung, falls nicht vorgegeben).
  const expected = expectType ?? typeFromExtension(new URL(url).pathname);
  if (expected && !expected.test(type)) fail(`Unerwarteter Typ „${type}“ für ${url.slice(ORIGIN.length)} (fehlt die Datei?)`);
  return res;
}

function typeFromExtension(pathname) {
  const ext = path.extname(pathname).toLowerCase();
  return (
    {
      '.js': /javascript/,
      '.css': /text\/css/,
      '.png': /image\/png/,
      '.woff2': /font\/woff2|application\/font-woff2|octet-stream/,
      '.json': /json/,
      '.webmanifest': /manifest\+json|application\/json/,
      '.html': /text\/html/,
    }[ext] ?? null
  );
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function scanExternalUrls() {
  const found = new Map();
  for (const file of walk(dist)) {
    if (!/\.(js|css|html|json|webmanifest|txt|svg)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/https?:\/\/[A-Za-z0-9.-]+[^\s"'`)<>\\]*/g)) {
      const url = m[0];
      if (url.startsWith(ORIGIN)) continue;
      if (ALLOWED_URL_PREFIXES.some((p) => url.startsWith(p))) continue;
      if (/^https?:\/\/$/.test(url)) continue;
      found.set(url, path.relative(dist, file));
    }
  }
  for (const [url, file] of found) fail(`Unbekannte externe Adresse im Build: ${url} (in ${file})`);
}

async function run() {
  // index.html
  const indexRes = await get(BASE_PATH, /text\/html/);
  const html = indexRes ? await indexRes.text() : '';
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^https?:/.test(ref)) {
      fail(`index.html verweist auf eine fremde Adresse: ${ref}`);
      continue;
    }
    if (!ref.startsWith(BASE_PATH)) fail(`index.html: Pfad ohne Unterpfad ${BASE_PATH}: ${ref}`);
    await get(ref);
  }
  for (const meta of [
    /name="viewport"[^>]*viewport-fit=cover/,
    /name="apple-mobile-web-app-capable" content="yes"/,
    /name="apple-mobile-web-app-status-bar-style"/,
    /rel="apple-touch-icon" href="\/eigenwaerts\/icons\/apple-touch-icon.png"/,
    /rel="manifest" href="\/eigenwaerts\/manifest.webmanifest"/,
    /name="theme-color" content="#F8F6F0"/,
  ]) {
    if (!meta.test(html)) fail(`index.html: ${meta} fehlt`);
  }

  // Manifest
  const manifestRes = await get('manifest.webmanifest', /manifest\+json|application\/json/);
  const manifest = manifestRes ? await manifestRes.json() : {};
  if (manifest.scope !== BASE_PATH) fail(`Manifest scope ist „${manifest.scope}“`);
  if (manifest.start_url !== BASE_PATH) fail(`Manifest start_url ist „${manifest.start_url}“`);
  if (manifest.display !== 'standalone') fail('Manifest display ist nicht standalone');
  if (manifest.background_color !== '#F8F6F0' || manifest.theme_color !== '#F8F6F0') fail('Manifest-Farben passen nicht zum Papier-Ton');
  if (!(manifest.icons ?? []).some((i) => i.purpose === 'maskable')) fail('Manifest ohne maskable-Icon');
  for (const icon of manifest.icons ?? []) await get(icon.src, /image\/png/);

  // Service Worker
  const swRes = await get('sw.js', /javascript/);
  const sw = swRes ? await swRes.text() : '';
  const precache = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
  for (const need of ['index.html', 'manifest.webmanifest', 'icons/apple-touch-icon.png']) {
    if (!precache.includes(need)) fail(`Precache ohne ${need}`);
  }
  if (!precache.some((u) => /^assets\/index-.*\.js$/.test(u))) fail('Precache ohne App-JavaScript');
  if (!precache.some((u) => /^assets\/index-.*\.css$/.test(u))) fail('Precache ohne App-CSS');
  if (!precache.some((u) => /^fonts\/nunito-.*\.woff2$/.test(u))) fail('Precache ohne Nunito-Schriften');
  if (precache.some((u) => u.startsWith('data/'))) fail('data/ steht im Precache (darf nie sein)');
  if (new Set(precache).size !== precache.length) fail('Doppelte Einträge im Precache');
  if (!/NetworkFirst/.test(sw) || !/eigenwaerts-wochenplaene/.test(sw)) fail('Keine NetworkFirst-Regel für data/');
  if (!sw.includes('\\/eigenwaerts\\/data\\/')) fail('NetworkFirst-Regel nennt den Pfad /eigenwaerts/data/ nicht');
  // Funktionen aus vite.config.ts landen als Quelltext in sw.js; Variablen der Konfiguration gibt es dort nicht.
  if (/\$\{BASE\}|\bBASE\b/.test(sw)) fail('sw.js verweist auf die Konfigurationsvariable BASE (im Service Worker undefiniert)');
  for (const u of precache) await get(u);
  const workbox = [...sw.matchAll(/"\.\/(workbox-[a-z0-9]+)(?:\.js)?"/g)].map((m) => `${m[1]}.js`);
  if (workbox.length === 0) fail('sw.js lädt kein Workbox-Modul (unerwarteter Aufbau)');
  for (const file of workbox) await get(file, /javascript/);

  // Schriften aus dem CSS
  const cssFiles = walk(path.join(dist, 'assets')).filter((f) => f.endsWith('.css'));
  for (const css of cssFiles) {
    for (const [, ref] of readFileSync(css, 'utf8').matchAll(/url\(([^)]+)\)/g)) {
      const clean = ref.replace(/["']/g, '');
      if (clean.startsWith('data:')) continue;
      if (/^https?:/.test(clean)) fail(`CSS lädt von fremder Adresse: ${clean}`);
      else await get(new URL(clean, `${BASE}assets/`).href);
    }
  }

  // Wochenplaene
  const indexJsonRes = await get('data/index.json', /json/);
  const index = indexJsonRes ? await indexJsonRes.json() : { weeks: [] };
  for (const week of index.weeks ?? []) await get(`data/${week.file}`, /json/);

  scanExternalUrls();
}

const server = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true,
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
const stop = () => {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {
    // schon beendet
  }
};

try {
  await waitForServer(BASE);
  await run();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
  console.error(log);
} finally {
  stop();
}

if (process.env.SMOKE_VERBOSE) console.log(checked.join('\n'));
if (problems.length) {
  console.error(`Smoke-Test fehlgeschlagen (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Smoke-Test bestanden: ${checked.length} Pfade unter ${BASE_PATH} erreichbar, keine fremden Adressen im Build.`);
