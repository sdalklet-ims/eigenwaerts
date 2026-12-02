import { describe, expect, it } from 'vitest';
import {
  checkPackageInvariants,
  createDefaultPackage,
  cutAfter,
  cutPoints,
  isEstimated,
  mergeAt,
  packagesOf,
  possibleCutPoints,
  uncut,
  type PackageEditResult,
} from '../../src/features/homework/logic';
import type { AssignmentPackage, WeeklyAssignment } from '../../src/types';
import { T1, assignment, ctx, pkgOf } from './fixtures';

const A = assignment('2026-KW49:2026-KW49-MA-01', [24, 25, 26, 27]);

function ok(result: PackageEditResult): Extract<PackageEditResult, { ok: true }> {
  if (!result.ok) throw new Error(`erwartet ok, bekam ${result.reason}: ${result.message}`);
  return result;
}

/** Wendet ein Ergebnis auf die Paketliste an (wie der Dienst). */
function apply(all: AssignmentPackage[], result: PackageEditResult): AssignmentPackage[] {
  const r = ok(result);
  const removed = new Set(r.removeIds);
  const byId = new Map(all.filter((p) => !removed.has(p.id)).map((p) => [p.id, p]));
  for (const p of r.put) byId.set(p.id, p);
  return [...byId.values()];
}

const pagesOf = (list: AssignmentPackage[], a: WeeklyAssignment = A) => packagesOf(list, a.id).map((p) => p.pages);

describe('Standard-Paket', () => {
  it('aus [24,25,26,27] entsteht genau ein Paket mit allen Seiten, noch nicht eingeschätzt', () => {
    const p = createDefaultPackage(A, T1);
    expect(p).toMatchObject({ id: `paket:${A.id}`, pages: [24, 25, 26, 27], status: 'offen', order: 0, calendarEventId: null, estimatedAt: null });
    expect(isEstimated(p)).toBe(false);
    expect(checkPackageInvariants(A, [p])).toEqual([]);
  });

  it('Seiten werden aufsteigend und ohne Doppelte übernommen', () => {
    const p = createDefaultPackage(assignment('x', [5, 1, 2, 2]), T1);
    expect(p.pages).toEqual([1, 2, 5]);
  });
});

describe('Schere: cutAfter / mergeAt', () => {
  it('Schnitt nach 25 und nach 26 ergibt [24–25], [26], [27]', () => {
    const c = ctx();
    let list = [createDefaultPackage(A, T1)];
    list = apply(list, cutAfter(list, A.id, 25, c));
    expect(pagesOf(list)).toEqual([[24, 25], [26, 27]]);
    list = apply(list, cutAfter(list, A.id, 26, c));
    expect(pagesOf(list)).toEqual([[24, 25], [26], [27]]);
    expect(packagesOf(list, A.id).map((p) => p.order)).toEqual([0, 1, 2]);
    expect(cutPoints(list, A.id)).toEqual([25, 26]);
    expect(checkPackageInvariants(A, list)).toEqual([]);
  });

  it('die ursprüngliche Aufgabe bleibt unverändert', () => {
    const before = structuredClone(A);
    const list = [createDefaultPackage(A, T1)];
    apply(list, cutAfter(list, A.id, 24, ctx()));
    expect(A).toEqual(before);
  });

  it('der vordere Teil behält die ID, der hintere bekommt eine neue', () => {
    const list = [createDefaultPackage(A, T1)];
    const r = ok(cutAfter(list, A.id, 25, ctx()));
    expect(r.packages[0]?.id).toBe(`paket:${A.id}`);
    expect(r.packages[1]?.id).toBe('paket:test-1');
  });

  it('Rückgängig: mergeAt hebt eine Trennung wieder auf', () => {
    const c = ctx();
    let list = [createDefaultPackage(A, T1)];
    list = apply(list, cutAfter(list, A.id, 25, c));
    list = apply(list, cutAfter(list, A.id, 26, c));
    list = apply(list, mergeAt(list, A.id, 25, c));
    expect(pagesOf(list)).toEqual([[24, 25, 26], [27]]);
    list = apply(list, uncut(list, A.id, 26, c));
    expect(pagesOf(list)).toEqual([[24, 25, 26, 27]]);
    expect(list).toHaveLength(1);
    expect(checkPackageInvariants(A, list)).toEqual([]);
  });

  it('alle 2^3 Schnittkombinationen: keine Seite geht verloren, keine doppelt; Rückgängig führt zurück', () => {
    const cuts = possibleCutPoints(A);
    expect(cuts).toEqual([24, 25, 26]);
    for (let mask = 0; mask < 8; mask++) {
      const chosen = cuts.filter((_, i) => mask & (1 << i));
      // Schnittreihenfolge variieren: vorwärts und rückwärts
      for (const order of [chosen, [...chosen].reverse()]) {
        const c = ctx();
        let list = [createDefaultPackage(A, T1)];
        for (const page of order) {
          list = apply(list, cutAfter(list, A.id, page, c));
          expect(checkPackageInvariants(A, list)).toEqual([]);
        }
        expect(list).toHaveLength(chosen.length + 1);
        expect(cutPoints(list, A.id)).toEqual(chosen);
        expect(packagesOf(list, A.id).flatMap((p) => p.pages)).toEqual([24, 25, 26, 27]);
        // alles rückgängig (in beliebiger Reihenfolge)
        for (const page of [...order].reverse()) {
          list = apply(list, mergeAt(list, A.id, page, c));
          expect(checkPackageInvariants(A, list)).toEqual([]);
        }
        expect(pagesOf(list)).toEqual([[24, 25, 26, 27]]);
      }
    }
  });

  it('nicht lückenlose Seiten [1,2,5]: Schnitt nur zwischen aufeinanderfolgenden Listenelementen', () => {
    const gap = assignment('gap', [1, 2, 5]);
    const c = ctx();
    let list = [createDefaultPackage(gap, T1)];
    expect(possibleCutPoints(gap)).toEqual([1, 2]);
    list = apply(list, cutAfter(list, gap.id, 2, c));
    expect(pagesOf(list, gap)).toEqual([[1, 2], [5]]);
    list = apply(list, cutAfter(list, gap.id, 1, c));
    expect(pagesOf(list, gap)).toEqual([[1], [2], [5]]);
    expect(checkPackageInvariants(gap, list)).toEqual([]);
    // Seiten, die es nicht gibt, oder Schnitt hinter dem letzten Element
    expect(cutAfter(list, gap.id, 3, c)).toMatchObject({ ok: false, reason: 'page_not_found' });
    expect(cutAfter(list, gap.id, 5, c)).toMatchObject({ ok: false, reason: 'no_cut_here' });
    list = apply(list, mergeAt(list, gap.id, 2, c));
    expect(pagesOf(list, gap)).toEqual([[1], [2, 5]]);
  });

  it('kein Schnitt hinter der letzten Seite eines Pakets, kein Zusammenlegen ohne Trennstelle', () => {
    const c = ctx();
    let list = [createDefaultPackage(A, T1)];
    expect(cutAfter(list, A.id, 27, c)).toMatchObject({ ok: false, needsConfirmation: false, reason: 'no_cut_here' });
    expect(mergeAt(list, A.id, 27, c)).toMatchObject({ ok: false, reason: 'no_cut_here' });
    expect(mergeAt(list, A.id, 25, c)).toMatchObject({ ok: false, reason: 'no_cut_here' });
    list = apply(list, cutAfter(list, A.id, 25, c));
    expect(cutAfter(list, A.id, 25, c)).toMatchObject({ ok: false, reason: 'no_cut_here' });
  });

  it('Aufgabe ohne Seitenzahlen: genau ein Paket, Schnitt wird freundlich abgelehnt', () => {
    const none = assignment('ohne', []);
    const list = [createDefaultPackage(none, T1)];
    expect(list[0]?.pages).toEqual([]);
    expect(checkPackageInvariants(none, list)).toEqual([]);
    const r = cutAfter(list, none.id, 1, ctx());
    expect(r).toMatchObject({ ok: false, reason: 'no_pages' });
    expect(!r.ok && r.message).toContain('bleibt ein Paket');
    expect(mergeAt(list, none.id, 1, ctx())).toMatchObject({ ok: false, reason: 'no_pages' });
  });

  it('Aufgabe ohne Paket: freundliche Meldung', () => {
    expect(cutAfter([], A.id, 25, ctx())).toMatchObject({ ok: false, reason: 'not_found' });
  });

  it('nach dem Zerlegen sind beide Teile noch nicht eingeschätzt', () => {
    const p = pkgOf(A, 'p1', [24, 25, 26, 27], { plannedMinutes: 60, estimatedAt: '2026-12-01T10:00:00.000Z' });
    const r = ok(cutAfter([p], A.id, 25, ctx()));
    expect(r.packages.map(isEstimated)).toEqual([false, false]);
  });
});

describe('Schutz von angefangenen, geschafften und eingeplanten Paketen', () => {
  it('ein geschafftes Paket wird nicht unbemerkt zerlegt oder zusammengelegt', () => {
    const done = pkgOf(A, 'p1', [24, 25, 26, 27], { status: 'geschafft', completedAt: T1 });
    const r = cutAfter([done], A.id, 25, ctx());
    expect(r).toMatchObject({ ok: false, needsConfirmation: false, reason: 'package_done' });
    expect(!r.ok && r.message).toMatch(/geschafft/);
    // auch nicht mit Bestätigung
    expect(cutAfter([done], A.id, 25, ctx(), { confirmed: true })).toMatchObject({ ok: false, reason: 'package_done' });

    const a = pkgOf(A, 'a', [24, 25], { order: 0 });
    const b = pkgOf(A, 'b', [26, 27], { order: 1, status: 'geschafft', completedAt: T1 });
    expect(mergeAt([a, b], A.id, 25, ctx(), { confirmed: true })).toMatchObject({ ok: false, reason: 'package_done' });
  });

  it('ein angefangenes Paket wird nicht zerlegt', () => {
    const started = pkgOf(A, 'p1', [24, 25, 26, 27], { status: 'angefangen' });
    expect(cutAfter([started], A.id, 25, ctx())).toMatchObject({ ok: false, reason: 'package_in_progress' });
    const a = pkgOf(A, 'a', [24, 25], { order: 0, status: 'angefangen' });
    const b = pkgOf(A, 'b', [26, 27], { order: 1 });
    expect(mergeAt([a, b], A.id, 25, ctx())).toMatchObject({ ok: false, reason: 'package_in_progress' });
  });

  it('ein eingeplantes Paket braucht eine Bestätigung; danach bleibt der Kalendereintrag beim vorderen Teil', () => {
    const scheduled = pkgOf(A, 'p1', [24, 25, 26, 27], { calendarEventId: 'termin:1', plannedMinutes: 60 });
    const ask = cutAfter([scheduled], A.id, 25, ctx());
    expect(ask).toMatchObject({ ok: false, needsConfirmation: true, reason: 'package_scheduled', packageIds: ['p1'] });

    const r = ok(cutAfter([scheduled], A.id, 25, ctx(), { confirmed: true }));
    const [front, back] = r.packages;
    expect(front).toMatchObject({ id: 'p1', pages: [24, 25], calendarEventId: 'termin:1', plannedMinutes: 60 });
    expect(isEstimated(front!)).toBe(true);
    expect(back).toMatchObject({ pages: [26, 27], calendarEventId: null, status: 'offen' });
    expect(isEstimated(back!)).toBe(false);
    expect(r.keptCalendarEventId).toBe('termin:1');
    expect(r.removeCalendarEventIds).toEqual([]);
    expect(r.message).toContain('Noch einzuplanen');
  });

  it('Zusammenlegen: das eingeplante Paket überlebt; sind beide eingeplant, wird nur der hintere Eintrag entfernt', () => {
    const a = pkgOf(A, 'a', [24, 25], { order: 0 });
    const b = pkgOf(A, 'b', [26, 27], { order: 1, calendarEventId: 'termin:b' });
    expect(mergeAt([a, b], A.id, 25, ctx())).toMatchObject({ ok: false, needsConfirmation: true, packageIds: ['b'] });
    const r1 = ok(mergeAt([a, b], A.id, 25, ctx(), { confirmed: true }));
    expect(r1.packages).toHaveLength(1);
    expect(r1.packages[0]).toMatchObject({ id: 'b', pages: [24, 25, 26, 27], calendarEventId: 'termin:b', order: 0 });
    expect(r1.removeIds).toEqual(['a']);
    expect(r1.removeCalendarEventIds).toEqual([]);

    const both = [pkgOf(A, 'a', [24, 25], { order: 0, calendarEventId: 'termin:a' }), { ...b }];
    const r2 = ok(mergeAt(both, A.id, 25, ctx(), { confirmed: true }));
    expect(r2.packages[0]).toMatchObject({ id: 'a', calendarEventId: 'termin:a' });
    expect(r2.removeCalendarEventIds).toEqual(['termin:b']);
  });

  it('andere Pakete derselben Aufgabe dürfen weiter zerlegt werden, auch wenn eines geschafft ist', () => {
    const c = ctx();
    const a = pkgOf(A, 'a', [24, 25], { order: 0, status: 'geschafft', completedAt: T1 });
    const b = pkgOf(A, 'b', [26, 27], { order: 1 });
    const list = apply([a, b], cutAfter([a, b], A.id, 26, c));
    expect(pagesOf(list)).toEqual([[24, 25], [26], [27]]);
    expect(packagesOf(list, A.id)[0]).toMatchObject({ id: 'a', status: 'geschafft' });
  });
});
