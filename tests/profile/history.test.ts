import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { NOW, opts } from './helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { compareAssessments, compareSubjectAssessments, latestAnswers } from '../../src/features/profile/logic';
import { HISTORY_MESSAGES, addSnapshot, latestSnapshot, listSnapshots } from '../../src/features/profile/services';
import type { LearningProfileSnapshot } from '../../src/types';

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

describe('Lernprofil-Verlauf', () => {
  it('neue Schnappschüsse mit Datum, nichts wird überschrieben, neueste zuerst', async () => {
    const o = opts();
    const a = await addSnapshot(db, '2026-12-02', [{ dimension: 'dranbleiben', value: 1 }, { dimension: 'anfangen', value: 3 }], [], o);
    const b = await addSnapshot(db, '2027-01-15', [{ dimension: 'dranbleiben', value: 3 }], [{ subjectId: 'fach:1', value: 5 }], o);
    const c = await addSnapshot(db, '2026-11-20', [{ dimension: 'pausen', value: 5 }], [], o);
    expect([a.ok, b.ok, c.ok]).toEqual([true, true, true]);
    const list = await listSnapshots(db);
    expect(list.map((s) => s.date)).toEqual(['2027-01-15', '2026-12-02', '2026-11-20']);
    expect((await latestSnapshot(db))?.date).toBe('2027-01-15');
    // der aeltere Schnappschuss ist unveraendert, der neue enthaelt nur die beantwortete Frage
    expect(list[1]?.assessments).toEqual([
      { dimension: 'dranbleiben', value: 1 },
      { dimension: 'anfangen', value: 3 },
    ]);
    expect(list[0]?.assessments).toEqual([{ dimension: 'dranbleiben', value: 3 }]);
    // juengste Antwort je Frage
    expect(latestAnswers(list).map((x) => [x.dimension, x.value, x.date])).toEqual([
      ['dranbleiben', 3, '2027-01-15'],
      ['anfangen', 3, '2026-12-02'],
      ['pausen', 5, '2026-11-20'],
    ]);
  });

  it('lehnt leere oder ungültige Angaben freundlich ab', async () => {
    expect(await addSnapshot(db, '2026-13-01', [{ dimension: 'anfangen', value: 3 }], [], opts())).toEqual({ ok: false, message: HISTORY_MESSAGES.date });
    expect(await addSnapshot(db, '2026-02-30', [{ dimension: 'anfangen', value: 3 }], [], opts())).toEqual({ ok: false, message: HISTORY_MESSAGES.date });
    expect(await addSnapshot(db, '2026-12-02', [], [], opts())).toEqual({ ok: false, message: HISTORY_MESSAGES.empty });
    expect(
      await addSnapshot(db, '2026-12-02', [{ dimension: 'gibtsnicht' as never, value: 3 }, { dimension: 'anfangen', value: 9 as never }], [], opts()),
    ).toEqual({ ok: false, message: HISTORY_MESSAGES.empty });
    expect(await listSnapshots(db)).toEqual([]);
    expect(await latestSnapshot(db)).toBeNull();
  });

  it('alte Schnappschüsse (nur alte Dimensionen) bleiben lesbar', async () => {
    const old: LearningProfileSnapshot = {
      id: 'lernprofil:alt',
      schemaVersion: 1,
      createdAt: NOW,
      updatedAt: NOW,
      date: '2026-10-01',
      assessments: [{ dimension: 'ordnung', value: 2 }, { dimension: 'hilfe-holen', value: 4 }],
      subjectAssessments: [],
      note: 'Notiz',
    };
    await db.put('learningProfiles', old);
    expect(await listSnapshots(db)).toEqual([old]);
    expect(compareAssessments(old, null).map((r) => r.dimension)).toEqual(['ordnung', 'hilfe-holen']);
  });
});

describe('compareAssessments (neutral)', () => {
  const frueher = { assessments: [{ dimension: 'dranbleiben' as const, value: 1 as const }, { dimension: 'anfangen' as const, value: 3 as const }] };
  const spaeter = { assessments: [{ dimension: 'dranbleiben' as const, value: 5 as const }, { dimension: 'einteilen' as const, value: 3 as const }, { dimension: 'anfangen' as const, value: 3 as const }] };

  it('stellt je Dimension vorher/nachher gegenüber', () => {
    expect(compareAssessments(frueher, spaeter)).toEqual([
      { dimension: 'dranbleiben', frage: 'Kannst du gut bei einer Aufgabe bleiben?', vorher: 1, nachher: 5, geaendert: true },
      { dimension: 'anfangen', frage: 'Weißt du, womit du anfangen möchtest?', vorher: 3, nachher: 3, geaendert: false },
      { dimension: 'einteilen', frage: 'Fällt es dir leicht, deine Aufgaben einzuteilen?', vorher: null, nachher: 3, geaendert: true },
    ]);
  });

  it('ist symmetrisch und enthält keine Wertung oder Richtung', () => {
    const forward = compareAssessments(frueher, spaeter);
    const backward = compareAssessments(spaeter, frueher);
    expect(forward.map((r) => r.geaendert)).toEqual(backward.map((r) => r.geaendert));
    for (const row of forward) expect(Object.keys(row).sort()).toEqual(['dimension', 'frage', 'geaendert', 'nachher', 'vorher']);
    expect(JSON.stringify(forward)).not.toMatch(/besser|schlechter|verbessert|Fortschritt|gesteigert/i);
    expect(compareAssessments(null, undefined)).toEqual([]);
  });

  it('Fach-Einschätzungen ebenso neutral, mit Fachname', () => {
    const rows = compareSubjectAssessments(
      { subjectAssessments: [{ subjectId: 'f1', value: 1 }] },
      { subjectAssessments: [{ subjectId: 'f1', value: 1 }, { subjectId: 'f2', value: 5 }] },
      [{ id: 'f1', name: 'Mathe' }, { id: 'f2', name: 'Deutsch' }],
    );
    expect(rows).toEqual([
      { subjectId: 'f2', fach: 'Deutsch', vorher: null, nachher: 5, geaendert: true },
      { subjectId: 'f1', fach: 'Mathe', vorher: 1, nachher: 1, geaendert: false },
    ]);
  });
});
