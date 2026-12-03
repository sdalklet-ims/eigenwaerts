// Startet die gebaute App mit `vite preview` und fuehrt die Browser-Tests aus.
// Aufruf: npm run test:e2e   (baut vorher mit npm run build)
// Nur ein Teil: E2E_ONLY=calendar|homework|profile|exams|daily|weekbook|a11y|pwa (E2E_GREP=<Muster> fuer einzelne Arbeiten-Tests);
// Screenshots: E2E_SHOTS=<Ordner>
// Nur lokal: Playwright wird global erwartet (require('playwright')), nur Chromium.
// Bewusst NICHT Teil der GitHub-Action (dort sind keine Browser garantiert).

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.E2E_PORT ?? 4179);
const BASE_URL = `http://127.0.0.1:${PORT}/eigenwaerts/`;

async function waitForServer(url, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // noch nicht bereit
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`vite preview antwortet nicht unter ${url}`);
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true,
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const stop = () => {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {
    // schon beendet
  }
};
process.on('SIGINT', () => {
  stop();
  process.exit(130);
});

let failed = 0;
try {
  await waitForServer(BASE_URL);
  process.env.E2E_BASE_URL = BASE_URL;
  const only = process.env.E2E_ONLY ?? '';
  if (!only || only === 'calendar') {
    const { runCalendarTests } = await import('./calendar.e2e.mjs');
    failed += await runCalendarTests(BASE_URL);
  }
  if (!only || only === 'homework') {
    const { runHomeworkTests } = await import('./homework.e2e.mjs');
    failed += await runHomeworkTests(BASE_URL);
  }
  if (!only || only === 'profile') {
    const { runProfileTests } = await import('./profile.e2e.mjs');
    failed += await runProfileTests(BASE_URL);
  }
  if (!only || only === 'exams') {
    const { runExamTests } = await import('./exams.e2e.mjs');
    failed += await runExamTests(BASE_URL);
  }
  if (!only || only === 'daily') {
    const { runDailyTests } = await import('./daily.e2e.mjs');
    failed += await runDailyTests(BASE_URL);
  }
  if (!only || only === 'weekbook') {
    const { runWeekbookTests } = await import('./weekbook.e2e.mjs');
    failed += await runWeekbookTests(BASE_URL);
  }
  if (!only || only === 'a11y') {
    const { runA11yTests } = await import('./a11y.e2e.mjs');
    failed += await runA11yTests(BASE_URL);
  }
  if (!only || only === 'pwa') {
    // Eigene Server mit echtem Service Worker (alter und neuer Build), siehe pwa.e2e.mjs
    const { runPwaTests } = await import('./pwa.e2e.mjs');
    failed += await runPwaTests();
  }
} catch (error) {
  console.error(error);
  console.error(serverLog);
  failed = Math.max(failed, 1);
} finally {
  stop();
}
process.exit(failed > 0 ? 1 : 0);
