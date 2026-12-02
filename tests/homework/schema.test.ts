// Das optionale Feld AssignmentPackage.estimatedAt ist additiv: keine DB-Migration,
// keine neue Strukturversion. Alte Datensaetze (ohne Feld) bleiben gueltig.
import { describe, expect, it } from 'vitest';
import { NOW, freshDb, makePackage } from '../helpers';
import { exportAll, importAll } from '../../src/storage';
import { createDefaultPackage, isEstimated, packageMinutes, setPlannedMinutes } from '../../src/features/homework/logic';
import { assignment } from './fixtures';

describe('estimatedAt (additives Feld)', () => {
  it('alte Pakete ohne Feld bleiben lesbar und gelten als eingeschätzt; Sicherung behält beides', async () => {
    const db = await freshDb();
    const legacy = makePackage('paket:alt', 'a', '2026-KW49', [1, 2]); // ohne estimatedAt
    expect('estimatedAt' in legacy).toBe(false);
    const fresh = createDefaultPackage(assignment('b', [3]), NOW);
    await db.put('assignmentPackages', legacy);
    await db.put('assignmentPackages', fresh);

    const backup = await exportAll(db, NOW);
    const db2 = await freshDb();
    expect(await importAll(db2, JSON.parse(JSON.stringify(backup)))).toMatchObject({ ok: true });
    const legacyBack = await db2.get('assignmentPackages', 'paket:alt');
    const freshBack = await db2.get('assignmentPackages', fresh.id);
    expect(legacyBack).toEqual(legacy);
    expect(isEstimated(legacyBack!)).toBe(true);
    expect(packageMinutes(legacyBack!)).toBe(30);
    expect(freshBack?.estimatedAt).toBeNull();
    expect(isEstimated(freshBack!)).toBe(false);
    const estimated = setPlannedMinutes(freshBack!, 45, NOW);
    expect(estimated.ok && isEstimated(estimated.pkg)).toBe(true);
  });
});
