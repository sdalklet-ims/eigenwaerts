// Wochenplaene laden: lokale JSON-Datei und Online-Abgleich ueber data/index.json.
// Nie Exceptions nach aussen, immer freundliche deutsche Meldungen, Teilerfolg moeglich.
// Nach jedem erfolgreichen Import: fehlende Faecher und Standard-Pakete anlegen
// (idempotent; bestehende Pakete, Planung und Erledigtes bleiben unberuehrt).

import {
  SCHEMA_VERSIONS,
  type AssignmentPackage,
  type Id,
  type ImportConflict,
  type ImportConflictKind,
  type IsoDateTime,
  type WeekId,
  type WeekSnapshot,
} from '../../../types';
import {
  importWeekFromJson,
  resolveImportConflict,
  type ConflictDecision,
  type EigenwaertsDatabase,
  type WeekImportPlan,
} from '../../../storage';
import { validateIndex } from '../../../utils/validateWeek';
import type { ValidationIssue } from '../../../utils/validation';
import { PLACEHOLDER_MINUTES, missingPages, normalizePages, packagesOf } from '../logic';
import { resolveContext, type ServiceOptions } from './context';
import { ensureDefaultPackages } from './packages';
import { ensureSubjects } from './subjects';

export const IMPORT_MESSAGES = {
  offline: 'Gerade kein Internet. Deine bisherigen Wochen sind trotzdem da.',
  serverError: 'Die Wochenpläne konnten gerade nicht geladen werden. Deine bisherigen Wochen sind trotzdem da.',
  badIndex: 'Die Liste der Wochenpläne ist gerade fehlerhaft. Deine bisherigen Wochen sind trotzdem da.',
  badWeek: 'Dieser Wochenplan ist fehlerhaft und wurde nicht übernommen.',
  notJson: 'Diese Datei ist kein lesbarer Wochenplan.',
  storage: 'Der Wochenplan konnte gerade nicht gespeichert werden. Versuch es bitte später noch einmal.',
  upToDate: 'Alles ist auf dem neuesten Stand.',
} as const;

export interface ConflictInfo {
  id: Id;
  kind: ImportConflictKind;
  targetId: Id;
  message: string;
  affectedPackageIds: Id[];
  hasProgress: boolean;
}

function conflictInfo(c: ImportConflict): ConflictInfo {
  return {
    id: c.id,
    kind: c.kind,
    targetId: c.targetId,
    message: c.message,
    affectedPackageIds: [...c.affectedPackageIds],
    hasProgress: c.hasProgress,
  };
}

/** Nach einem Import: Faecher und Standard-Pakete der Woche sicherstellen. */
async function afterImport(db: EigenwaertsDatabase, weekId: WeekId, options: ServiceOptions): Promise<AssignmentPackage[]> {
  await ensureSubjects(db, { ...options, weekId });
  return ensureDefaultPackages(db, weekId, options);
}

// ---------------------------------------------------------------- lokale Datei

export type LocalImportResult =
  | {
      ok: true;
      weekId: WeekId;
      status: WeekImportPlan['status'];
      message: string;
      conflicts: ConflictInfo[];
      createdPackages: AssignmentPackage[];
      warnings: ValidationIssue[];
    }
  | { ok: false; message: string; errors: ValidationIssue[] };

/** Importiert den Text einer lokal gewaehlten Wochenplan-Datei. Wirft nie. */
export async function importLocalWeekFile(
  db: EigenwaertsDatabase,
  text: string,
  options: ServiceOptions = {},
): Promise<LocalImportResult> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: IMPORT_MESSAGES.notJson, errors: [{ path: '', message: IMPORT_MESSAGES.notJson }] };
  }
  const { clock } = resolveContext(options);
  try {
    const result = await importWeekFromJson(db, data, clock());
    if (!result.ok) return { ok: false, message: IMPORT_MESSAGES.badWeek, errors: result.errors };
    const { plan } = result;
    if (plan.status === 'abgelehnt' || plan.status === 'veraltet') {
      return { ok: false, message: plan.message, errors: [{ path: 'revision', message: plan.message }] };
    }
    const createdPackages = await afterImport(db, plan.weekId, options);
    return {
      ok: true,
      weekId: plan.weekId,
      status: plan.status,
      message: plan.message,
      conflicts: plan.conflicts.map(conflictInfo),
      createdPackages,
      warnings: result.warnings,
    };
  } catch {
    return { ok: false, message: IMPORT_MESSAGES.storage, errors: [] };
  }
}

// ---------------------------------------------------------------- online

/** Das Noetigste einer fetch-Antwort (echtes Response passt). */
export interface FetchResponseLike {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}
export type FetchLike = (url: string, init: { cache: RequestCache }) => Promise<FetchResponseLike>;

export interface CheckOptions extends ServiceOptions {
  db: EigenwaertsDatabase;
  /** Basis der App, z. B. "/eigenwaerts/" (Standard: import.meta.env.BASE_URL). */
  baseUrl?: string;
  fetchImpl?: FetchLike;
  /** Zeitpunkt der Pruefung (Standard: clock()). */
  now?: IsoDateTime;
}

export type WeekCheckStatus = 'neu' | 'aktualisiert' | 'unverändert' | 'fehler';

export interface WeekCheckEntry {
  weekId: WeekId;
  status: WeekCheckStatus;
  /** Revision laut Index. */
  revision: number;
  message: string;
  conflicts?: ConflictInfo[];
  createdPackages?: number;
}

export interface CheckResult {
  /** false = die Liste der Wochenplaene konnte nicht geladen werden. */
  ok: boolean;
  offline: boolean;
  message: string;
  weeks: WeekCheckEntry[];
  checkedAt: IsoDateTime;
}

function withSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

function withQuery(url: string, query: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

type Loaded = { ok: true; data: unknown } | { ok: false; offline: boolean };

async function loadJson(fetchImpl: FetchLike, url: string): Promise<Loaded> {
  let response: FetchResponseLike;
  try {
    response = await fetchImpl(url, { cache: 'no-store' });
  } catch {
    return { ok: false, offline: true };
  }
  if (!response.ok) return { ok: false, offline: false };
  try {
    return { ok: true, data: JSON.parse(await response.text()) as unknown };
  } catch {
    return { ok: false, offline: false };
  }
}

function defaultBaseUrl(): string {
  try {
    return import.meta.env.BASE_URL ?? '/';
  } catch {
    return '/';
  }
}

function defaultFetch(): FetchLike | null {
  return typeof globalThis.fetch === 'function' ? (url, init) => globalThis.fetch(url, init) : null;
}

/** Braucht diese Woche einen Abruf? (neu, hoehere Revision oder neueres updatedAt bei gleicher Revision) */
function needsFetch(entry: { revision: number; updatedAt: string }, latest: WeekSnapshot | undefined): boolean {
  if (!latest) return true;
  if (entry.revision > latest.revision) return true;
  if (entry.revision < latest.revision) return false;
  const local = latest.data.updatedAt;
  return local !== undefined && Date.parse(entry.updatedAt) > Date.parse(local);
}

function summarizeCheck(weeks: WeekCheckEntry[]): string {
  const count = (s: WeekCheckStatus) => weeks.filter((w) => w.status === s).length;
  const neu = count('neu');
  const akt = count('aktualisiert');
  const err = count('fehler');
  const conflicts = weeks.reduce((n, w) => n + (w.conflicts?.length ?? 0), 0);
  const parts: string[] = [];
  if (neu) parts.push(neu === 1 ? 'Eine neue Woche ist da.' : `${neu} neue Wochen sind da.`);
  if (akt) parts.push(akt === 1 ? 'Eine Woche wurde aktualisiert.' : `${akt} Wochen wurden aktualisiert.`);
  if (conflicts) parts.push(conflicts === 1 ? 'Eine Änderung wartet auf deine Entscheidung.' : `${conflicts} Änderungen warten auf deine Entscheidung.`);
  if (err) parts.push(err === 1 ? 'Eine Woche konnte gerade nicht geladen werden.' : `${err} Wochen konnten gerade nicht geladen werden.`);
  return parts.length ? parts.join(' ') : IMPORT_MESSAGES.upToDate;
}

/**
 * Prueft data/index.json und laedt nur neue oder aktualisierte Wochen. Wirft nie.
 * Doppelte Importe erzeugen nichts; hoehere Revisionen erzeugen Konflikte (bestehendes
 * Verhalten von importWeekPlan) und veraendern weder Pakete noch Planung.
 */
export async function checkForNewWeeks(options: CheckOptions): Promise<CheckResult> {
  const ctx = resolveContext(options);
  const checkedAt = options.now ?? ctx.clock();
  const fetchImpl = options.fetchImpl ?? defaultFetch();
  const fail = (offline: boolean, message: string): CheckResult => ({ ok: false, offline, message, weeks: [], checkedAt });
  if (!fetchImpl) return fail(true, IMPORT_MESSAGES.offline);

  const base = withSlash(options.baseUrl ?? defaultBaseUrl());
  const bust = `t=${Date.parse(checkedAt) || 0}`;
  const index = await loadJson(fetchImpl, withQuery(`${base}data/index.json`, bust));
  if (!index.ok) return fail(index.offline, index.offline ? IMPORT_MESSAGES.offline : IMPORT_MESSAGES.serverError);
  const validIndex = validateIndex(index.data);
  if (!validIndex.ok) return fail(false, IMPORT_MESSAGES.badIndex);

  const { db } = options;
  const weeks: WeekCheckEntry[] = [];
  let offlineDuring = false;
  for (const entry of validIndex.data.weeks) {
    const base0: Pick<WeekCheckEntry, 'weekId' | 'revision'> = { weekId: entry.weekId, revision: entry.revision };
    try {
      const snapshots = await db.getAllFromIndex('weekSnapshots', 'byWeek', entry.weekId);
      const latest = snapshots.sort((a, b) => b.revision - a.revision)[0];
      if (!needsFetch(entry, latest)) {
        // Idempotente Reparatur: fehlende Standard-Pakete (z. B. nach Abbruch) nachtragen.
        const created = latest ? await afterImport(db, entry.weekId, options) : [];
        weeks.push({ ...base0, status: 'unverändert', message: `${entry.weekId} ist schon aktuell.`, ...(created.length ? { createdPackages: created.length } : {}) });
        continue;
      }
      const file = await loadJson(fetchImpl, withQuery(`${base}data/${entry.file}`, `r=${entry.revision}&${bust}`));
      if (!file.ok) {
        if (file.offline) offlineDuring = true;
        weeks.push({ ...base0, status: 'fehler', message: file.offline ? IMPORT_MESSAGES.offline : IMPORT_MESSAGES.serverError });
        continue;
      }
      const weekId = (file.data as { weekId?: unknown } | null)?.weekId;
      if (weekId !== entry.weekId) {
        weeks.push({ ...base0, status: 'fehler', message: `${IMPORT_MESSAGES.badWeek} (Die Datei gehört nicht zu ${entry.weekId}.)` });
        continue;
      }
      const result = await importWeekFromJson(db, file.data, checkedAt);
      if (!result.ok) {
        weeks.push({ ...base0, status: 'fehler', message: IMPORT_MESSAGES.badWeek });
        continue;
      }
      const { plan } = result;
      if (plan.status === 'abgelehnt') {
        weeks.push({ ...base0, status: 'fehler', message: plan.message });
        continue;
      }
      const created = await afterImport(db, entry.weekId, options);
      const status: WeekCheckStatus = plan.status === 'neu' ? 'neu' : plan.status === 'aktualisiert' ? 'aktualisiert' : 'unverändert';
      weeks.push({
        ...base0,
        status,
        message: plan.message,
        ...(plan.conflicts.length ? { conflicts: plan.conflicts.map(conflictInfo) } : {}),
        ...(created.length ? { createdPackages: created.length } : {}),
      });
    } catch {
      weeks.push({ ...base0, status: 'fehler', message: IMPORT_MESSAGES.storage });
    }
  }
  const anyImported = weeks.some((w) => w.status === 'neu' || w.status === 'aktualisiert');
  const offline = offlineDuring && !anyImported;
  return { ok: true, offline, message: offline ? IMPORT_MESSAGES.offline : summarizeCheck(weeks), weeks, checkedAt };
}

// ---------------------------------------------------------------- Konflikte

export interface ConflictPackageReport {
  /** Pakete mit Seiten, die es in der Aufgabe nicht mehr gibt (bleiben erhalten). */
  packagesWithMissingPages: { packageId: Id; pages: number[] }[];
  /** Neu angelegte Pakete fuer Seiten, die vorher in keinem Paket waren. */
  addedPackages: AssignmentPackage[];
  /** Pakete einer gestrichenen Aufgabe (bleiben erhalten). */
  withdrawnPackageIds: Id[];
  message: string | null;
}

export type ResolveWithPackagesResult =
  | { ok: true; conflict: ImportConflict; report: ConflictPackageReport }
  | { ok: false; message: string };

/** Zusammenhaengende Abschnitte (aufeinanderfolgende Listenelemente) nicht abgedeckter Seiten. */
function uncoveredRuns(pages: number[], covered: Set<number>): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  for (const p of pages) {
    if (covered.has(p)) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) runs.push(run);
  return runs;
}

/**
 * Entscheidung des Kindes zu einem Konflikt umsetzen (resolveImportConflict) und die Pakete
 * der Aufgabe pruefen. Bei „uebernehmen“: Pakete mit nun fehlenden Seiten werden gemeldet,
 * nie geloescht; neu hinzugekommene Seiten bekommen ein eigenes offenes Paket; Pflicht/
 * freiwillig der Pakete folgt der uebernommenen Aufgabe. Planung und Status bleiben.
 */
export async function resolveConflictWithPackages(
  db: EigenwaertsDatabase,
  conflictId: Id,
  decision: ConflictDecision,
  options: ServiceOptions = {},
): Promise<ResolveWithPackagesResult> {
  const ctx = resolveContext(options);
  const now = ctx.clock();
  let resolved;
  try {
    resolved = await resolveImportConflict(db, conflictId, decision, now);
  } catch {
    return { ok: false, message: IMPORT_MESSAGES.storage };
  }
  if (!resolved.ok) return resolved;
  const conflict = resolved.conflict;
  const report: ConflictPackageReport = { packagesWithMissingPages: [], addedPackages: [], withdrawnPackageIds: [], message: null };
  if (decision !== 'uebernehmen' || (conflict.kind !== 'aufgabe-geaendert' && conflict.kind !== 'aufgabe-entfernt')) {
    return { ok: true, conflict, report };
  }

  const tx = db.transaction(['assignments', 'assignmentPackages'], 'readwrite');
  const store = tx.objectStore('assignmentPackages');
  const assignment = await tx.objectStore('assignments').get(conflict.targetId);
  const own = packagesOf(await store.index('byAssignment').getAll(conflict.targetId), conflict.targetId);
  if (assignment && conflict.kind === 'aufgabe-entfernt') {
    report.withdrawnPackageIds = own.map((p) => p.id);
  } else if (assignment) {
    for (const p of own) {
      const missing = missingPages(p, assignment);
      if (missing.length) report.packagesWithMissingPages.push({ packageId: p.id, pages: missing });
      if (p.required !== assignment.required) await store.put({ ...p, required: assignment.required, updatedAt: now });
    }
    const covered = new Set(own.flatMap((p) => p.pages));
    const pages = normalizePages(assignment.pages);
    let order = own.reduce((m, p) => Math.max(m, p.order), -1);
    for (const run of uncoveredRuns(pages, covered)) {
      const pkg: AssignmentPackage = {
        id: ctx.makeId('paket'),
        schemaVersion: SCHEMA_VERSIONS.assignmentPackage,
        createdAt: now,
        updatedAt: now,
        assignmentId: assignment.id,
        weekId: assignment.weekId,
        title: null,
        pages: run,
        plannedMinutes: PLACEHOLDER_MINUTES,
        estimatedAt: null,
        required: assignment.required,
        status: 'offen',
        order: ++order,
        calendarEventId: null,
        completedAt: null,
      };
      await store.put(pkg);
      report.addedPackages.push(pkg);
    }
  }
  await tx.done;

  const parts: string[] = [];
  const missingCount = report.packagesWithMissingPages.length;
  if (missingCount) {
    parts.push(
      missingCount === 1
        ? 'Ein Paket hat Seiten, die nicht mehr in der Aufgabe stehen. Es bleibt erhalten – schau es dir gern an.'
        : `${missingCount} Pakete haben Seiten, die nicht mehr in der Aufgabe stehen. Sie bleiben erhalten – schau sie dir gern an.`,
    );
  }
  if (report.addedPackages.length) parts.push('Für die neuen Seiten gibt es ein neues Paket.');
  if (report.withdrawnPackageIds.length) parts.push('Deine Pakete zu dieser Aufgabe bleiben erhalten.');
  report.message = parts.length ? parts.join(' ') : null;
  return { ok: true, conflict, report };
}
