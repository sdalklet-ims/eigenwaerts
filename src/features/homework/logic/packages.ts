// Zerlegung einer Aufgabe in Pakete ("Schere"). Rein, ohne Seiteneffekte.
//
// Grundsaetze:
// - Aus einer Aufgabe entsteht zuerst genau EIN Paket mit allen Seiten (aufsteigend).
// - Eine Trennstelle liegt immer zwischen zwei aufeinanderfolgenden Elementen der
//   Seitenliste (auch bei Luecken wie [1, 2, 5]: Trennstellen nach 1 und nach 2).
// - Jede Seite liegt in genau einem Paket, Pakete sind zusammenhaengend, order = 0, 1, …
//   in Seitenreihenfolge. Die Aufgabe selbst wird nie veraendert.
// - Angefangene/geschaffte Pakete werden nie zerlegt oder zusammengefuehrt.
// - Eingeplante Pakete nur nach Rueckfrage (needsConfirmation). Der Kalendereintrag bleibt
//   dann beim Teil, der die Paket-ID behaelt (beim Zerlegen der vordere Teil, beim
//   Zusammenfuehren das eingeplante Paket). Seine Uhrzeit wird nie automatisch geaendert.
//   Waren beim Zusammenfuehren beide eingeplant, wird der Eintrag des hinteren entfernt
//   (das Kind hat zugestimmt).
// - Zeitschaetzungen: Teile ohne Kalendereintrag werden "noch nicht eingeschaetzt",
//   weil die alte Schaetzung fuer alle Seiten galt. Der Teil mit Kalendereintrag behaelt
//   seine Minuten (passend zur Dauer des Eintrags).

import { SCHEMA_VERSIONS, type AssignmentPackage, type Id, type IsoDateTime, type WeeklyAssignment } from '../../../types';
import type { Clock, IdFactory } from '../../calendar/logic';
import { PLACEHOLDER_MINUTES, clearEstimate } from './estimate';
import { formatPages, normalizePages } from './pages';

export interface HomeworkContext {
  clock: Clock;
  makeId: IdFactory;
}

/** Deterministische ID des Standard-Pakets: ein zweiter Lauf trifft denselben Datensatz. */
export function defaultPackageId(assignmentId: Id): Id {
  return `paket:${assignmentId}`;
}

/** Das eine Startpaket einer Aufgabe (alle Seiten, noch nicht eingeschaetzt). */
export function createDefaultPackage(assignment: WeeklyAssignment, now: IsoDateTime): AssignmentPackage {
  return {
    id: defaultPackageId(assignment.id),
    schemaVersion: SCHEMA_VERSIONS.assignmentPackage,
    createdAt: now,
    updatedAt: now,
    assignmentId: assignment.id,
    weekId: assignment.weekId,
    title: null,
    pages: normalizePages(assignment.pages),
    plannedMinutes: PLACEHOLDER_MINUTES,
    estimatedAt: null,
    required: assignment.required,
    status: 'offen',
    order: 0,
    calendarEventId: null,
    completedAt: null,
  };
}

function firstPage(p: AssignmentPackage): number {
  return p.pages.length ? Math.min(...p.pages) : Number.POSITIVE_INFINITY;
}

/** Pakete einer Aufgabe in Anzeigereihenfolge (order, dann erste Seite, dann ID). */
export function packagesOf(packages: readonly AssignmentPackage[], assignmentId: Id): AssignmentPackage[] {
  return packages
    .filter((p) => p.assignmentId === assignmentId)
    .sort((a, b) => a.order - b.order || firstPage(a) - firstPage(b) || a.id.localeCompare(b.id));
}

/** Seiten, nach denen gerade eine Trennstelle liegt (letzte Seite jedes Pakets ausser dem letzten). */
export function cutPoints(packages: readonly AssignmentPackage[], assignmentId: Id): number[] {
  const own = packagesOf(packages, assignmentId);
  return own.slice(0, -1).map((p) => p.pages[p.pages.length - 1]).filter((p): p is number => p !== undefined);
}

/** Alle moeglichen Trennstellen einer Aufgabe (nach jeder Seite ausser der letzten). */
export function possibleCutPoints(assignment: Pick<WeeklyAssignment, 'pages'>): number[] {
  return normalizePages(assignment.pages).slice(0, -1);
}

export type PackageEditRejectReason =
  | 'not_found'
  | 'no_pages'
  | 'page_not_found'
  | 'no_cut_here'
  | 'package_in_progress'
  | 'package_done';

export type PackageEditResult =
  | {
      ok: true;
      /** Alle Pakete der Aufgabe nach dem Schritt (Anzeigereihenfolge). */
      packages: AssignmentPackage[];
      /** Zu speichernde (neue oder geaenderte) Pakete. */
      put: AssignmentPackage[];
      /** Zu loeschende Pakete (ihre Seiten stecken jetzt in einem anderen Paket). */
      removeIds: Id[];
      /** Kalendereintraege, die mit Zustimmung entfernt werden. */
      removeCalendarEventIds: Id[];
      /** Kalendereintrag, der erhalten bleibt (falls ein beteiligtes Paket eingeplant war). */
      keptCalendarEventId: Id | null;
      message: string;
    }
  | { ok: false; needsConfirmation: true; reason: 'package_scheduled'; message: string; packageIds: Id[] }
  | { ok: false; needsConfirmation: false; reason: PackageEditRejectReason; message: string };

export interface PackageEditOptions {
  /** Das Kind hat der Rueckfrage zu eingeplanten Paketen zugestimmt. */
  confirmed?: boolean;
}

export const PACKAGE_EDIT_MESSAGES = {
  not_found: 'Diese Aufgabe hat noch kein Paket.',
  no_pages: 'Diese Aufgabe hat keine Seitenzahlen. Sie bleibt ein Paket.',
  page_not_found: 'Diese Seite gehört nicht zu der Aufgabe.',
  no_cut_here: 'Hier ist keine Stelle zum Schneiden.',
  no_merge_here: 'Hier ist keine Trennstelle.',
  package_in_progress: 'Dieses Paket hast du schon angefangen. Es bleibt so, wie es ist.',
  package_done: 'Dieses Paket hast du schon geschafft. Es bleibt so, wie es ist.',
  confirm_cut: (label: string) => `${label} ist schon im Kalender eingeplant. Möchtest du es trotzdem teilen?`,
  confirm_merge: 'Ein Paket davon ist schon im Kalender eingeplant. Möchtest du die Pakete trotzdem zusammenlegen?',
  confirm_merge_both:
    'Beide Pakete sind schon im Kalender eingeplant. Wenn du sie zusammenlegst, bleibt nur der erste Kalendereintrag. Möchtest du das?',
} as const;

function reject(reason: PackageEditRejectReason, message: string = PACKAGE_EDIT_MESSAGES[reason]): PackageEditResult {
  return { ok: false, needsConfirmation: false, reason, message };
}

function blockedByStatus(p: AssignmentPackage): PackageEditResult | null {
  if (p.status === 'geschafft') return reject('package_done');
  if (p.status === 'angefangen') return reject('package_in_progress');
  return null;
}

function label(p: Pick<AssignmentPackage, 'pages'>): string {
  return p.pages.length ? formatPages(p.pages) : 'Das Paket';
}

/** Vergibt order 0, 1, … nach Seitenreihenfolge und sammelt geaenderte Pakete. */
function renumber(list: AssignmentPackage[], changed: Map<Id, AssignmentPackage>, now: IsoDateTime): AssignmentPackage[] {
  const sorted = [...list].sort((a, b) => firstPage(a) - firstPage(b) || a.order - b.order || a.id.localeCompare(b.id));
  return sorted.map((p, i) => {
    if (p.order === i) return p;
    const next = { ...p, order: i, updatedAt: now };
    changed.set(next.id, next);
    return next;
  });
}

/**
 * Schneidet nach der Seite `page`: das Paket, das `page` enthaelt, wird hinter `page` geteilt.
 * Beispiel: [24–27], Schnitt nach 25 → [24–25], [26–27].
 */
export function cutAfter(
  packages: readonly AssignmentPackage[],
  assignmentId: Id,
  page: number,
  ctx: HomeworkContext,
  options: PackageEditOptions = {},
): PackageEditResult {
  const own = packagesOf(packages, assignmentId);
  if (own.length === 0) return reject('not_found');
  if (own.every((p) => p.pages.length === 0)) return reject('no_pages');
  const target = own.find((p) => p.pages.includes(page));
  if (!target) return reject('page_not_found');
  const pages = [...target.pages];
  const at = pages.indexOf(page);
  if (at === pages.length - 1) return reject('no_cut_here');

  const blocked = blockedByStatus(target);
  if (blocked) return blocked;
  const scheduled = target.calendarEventId !== null;
  if (scheduled && !options.confirmed) {
    return {
      ok: false,
      needsConfirmation: true,
      reason: 'package_scheduled',
      message: PACKAGE_EDIT_MESSAGES.confirm_cut(label(target)),
      packageIds: [target.id],
    };
  }

  const now = ctx.clock();
  const frontBase: AssignmentPackage = { ...target, pages: pages.slice(0, at + 1), updatedAt: now };
  const front = scheduled ? frontBase : clearEstimate(frontBase, now);
  const back: AssignmentPackage = clearEstimate(
    {
      ...target,
      id: ctx.makeId('paket'),
      createdAt: now,
      updatedAt: now,
      title: null,
      pages: pages.slice(at + 1),
      status: 'offen',
      calendarEventId: null,
      completedAt: null,
    },
    now,
  );

  const changed = new Map<Id, AssignmentPackage>([
    [front.id, front],
    [back.id, back],
  ]);
  const next = renumber([...own.filter((p) => p.id !== target.id), front, back], changed, now);
  const finalFront = changed.get(front.id) ?? front;
  const finalBack = changed.get(back.id) ?? back;
  return {
    ok: true,
    packages: next,
    put: [...changed.values()],
    removeIds: [],
    removeCalendarEventIds: [],
    keptCalendarEventId: target.calendarEventId,
    message: scheduled
      ? `${label(finalFront)} bleibt im Kalender. ${label(finalBack)} liegt jetzt bei „Noch einzuplanen“.`
      : `Geteilt: ${label(finalFront)} und ${label(finalBack)}.`,
  };
}

/**
 * Macht die Trennstelle nach `page` rueckgaengig: das Paket, das mit `page` endet, und das
 * folgende Paket werden zu einem Paket.
 */
export function mergeAt(
  packages: readonly AssignmentPackage[],
  assignmentId: Id,
  page: number,
  ctx: HomeworkContext,
  options: PackageEditOptions = {},
): PackageEditResult {
  const own = packagesOf(packages, assignmentId);
  if (own.length === 0) return reject('not_found');
  if (own.every((p) => p.pages.length === 0)) return reject('no_pages');
  const index = own.findIndex((p) => p.pages[p.pages.length - 1] === page);
  if (index < 0) {
    return own.some((p) => p.pages.includes(page))
      ? reject('no_cut_here', PACKAGE_EDIT_MESSAGES.no_merge_here)
      : reject('page_not_found');
  }
  const a = own[index];
  const b = own[index + 1];
  if (!a || !b) return reject('no_cut_here', PACKAGE_EDIT_MESSAGES.no_merge_here);

  const blocked = blockedByStatus(a) ?? blockedByStatus(b);
  if (blocked) return blocked;

  const scheduledIds = [a, b].filter((p) => p.calendarEventId !== null).map((p) => p.id);
  if (scheduledIds.length > 0 && !options.confirmed) {
    return {
      ok: false,
      needsConfirmation: true,
      reason: 'package_scheduled',
      message: scheduledIds.length === 2 ? PACKAGE_EDIT_MESSAGES.confirm_merge_both : PACKAGE_EDIT_MESSAGES.confirm_merge,
      packageIds: scheduledIds,
    };
  }

  const now = ctx.clock();
  // Ueberlebendes Paket: das eingeplante (bei beiden: das vordere), damit der
  // Kalendereintrag weiter auf eine existierende Paket-ID zeigt.
  const survivor = a.calendarEventId !== null || b.calendarEventId === null ? a : b;
  const other = survivor === a ? b : a;
  const mergedBase: AssignmentPackage = { ...survivor, pages: [...a.pages, ...b.pages], updatedAt: now };
  const merged = survivor.calendarEventId !== null ? mergedBase : clearEstimate(mergedBase, now);

  const changed = new Map<Id, AssignmentPackage>([[merged.id, merged]]);
  const next = renumber([...own.filter((p) => p.id !== a.id && p.id !== b.id), merged], changed, now);
  const removeCalendarEventIds = other.calendarEventId !== null ? [other.calendarEventId] : [];
  return {
    ok: true,
    packages: next,
    put: [...changed.values()],
    removeIds: [other.id],
    removeCalendarEventIds,
    keptCalendarEventId: survivor.calendarEventId,
    message: `Zusammengelegt: ${label(merged)}.`,
  };
}

/** Alias: Trennung rueckgaengig machen. */
export const uncut = mergeAt;

/**
 * Prueft die Zerlegungs-Invarianten einer Aufgabe. Leere Liste = alles in Ordnung.
 * (Fuer Tests und als Sicherheitsnetz vor dem Speichern.)
 */
export function checkPackageInvariants(assignment: Pick<WeeklyAssignment, 'id' | 'pages'>, packages: readonly AssignmentPackage[]): string[] {
  const problems: string[] = [];
  const own = packagesOf(packages, assignment.id);
  const pages = normalizePages(assignment.pages);
  if (own.length === 0) return ['Kein Paket vorhanden.'];
  if (pages.length === 0) {
    if (own.length !== 1) problems.push(`Aufgabe ohne Seiten hat ${own.length} Pakete.`);
    if (own.some((p) => p.pages.length > 0)) problems.push('Paket enthält Seiten, die Aufgabe hat keine.');
    return problems;
  }
  const seen = new Map<number, number>();
  for (const p of own) for (const page of p.pages) seen.set(page, (seen.get(page) ?? 0) + 1);
  for (const page of pages) {
    const n = seen.get(page) ?? 0;
    if (n === 0) problems.push(`Seite ${page} fehlt.`);
    if (n > 1) problems.push(`Seite ${page} ist ${n}-mal vorhanden.`);
  }
  for (const page of seen.keys()) if (!pages.includes(page)) problems.push(`Seite ${page} gehört nicht zur Aufgabe.`);
  let cursor = 0;
  own.forEach((p, i) => {
    if (p.order !== i) problems.push(`Paket ${p.id} hat order ${p.order}, erwartet ${i}.`);
    if (p.pages.length === 0) problems.push(`Paket ${p.id} ist leer.`);
    for (const page of p.pages) {
      if (pages[cursor] !== page) {
        problems.push(`Paket ${p.id} ist nicht zusammenhängend oder nicht aufsteigend.`);
        break;
      }
      cursor++;
    }
  });
  return problems;
}

/** Seiten eines Pakets, die in der (aktuellen) Aufgabe nicht mehr vorkommen. */
export function missingPages(pkg: Pick<AssignmentPackage, 'pages'>, assignment: Pick<WeeklyAssignment, 'pages'>): number[] {
  const current = new Set(assignment.pages);
  return pkg.pages.filter((p) => !current.has(p));
}

/** Seiten der Aufgabe, die in keinem Paket stecken (z. B. nach einer uebernommenen Aenderung). */
export function uncoveredPages(assignment: Pick<WeeklyAssignment, 'id' | 'pages'>, packages: readonly AssignmentPackage[]): number[] {
  const covered = new Set(packagesOf(packages, assignment.id).flatMap((p) => p.pages));
  return normalizePages(assignment.pages).filter((p) => !covered.has(p));
}
