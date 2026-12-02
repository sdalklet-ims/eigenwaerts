import { describe, expect, it } from 'vitest';
import {
  ALL_ESTIMATE_OPTIONS,
  ALL_REQUIRED_DONE_TEXT,
  ESTIMATE_OPTIONS,
  buildManualAssignment,
  computeWeekProgress,
  doneOfTotalText,
  formatPages,
  groupPackagesBySubject,
  isEstimated,
  nextSubjectColor,
  optionalText,
  packageMinutes,
  parsePageInput,
  planMissingSubjects,
  remainingText,
  setPlannedMinutes,
  setStatus,
  statusForEvent,
  subjectColorVar,
  subjectPackageNoun,
  weekRequiredText,
} from '../../src/features/homework/logic';
import { SCHEMA_VERSIONS, type Subject } from '../../src/types';
import { T0, T1, WEDNESDAY, assignment, counterIds, pkgOf } from './fixtures';

describe('Seiten', () => {
  it('liest „24-27, 30“ und andere Schreibweisen', () => {
    expect(parsePageInput('24-27, 30')).toEqual({ ok: true, pages: [24, 25, 26, 27, 30] });
    expect(parsePageInput('S. 12 bis 14; 20')).toEqual({ ok: true, pages: [12, 13, 14, 20] });
    expect(parsePageInput('Seite 5 und 7')).toEqual({ ok: true, pages: [5, 7] });
    expect(parsePageInput('27–24')).toEqual({ ok: true, pages: [24, 25, 26, 27] });
    expect(parsePageInput('3 3 1')).toEqual({ ok: true, pages: [1, 3] });
    expect(parsePageInput('  ')).toEqual({ ok: true, pages: [] });
  });

  it('lehnt Unlesbares freundlich ab, ohne zu werfen', () => {
    const r = parsePageInput('vierundzwanzig');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('24-27, 30');
    expect(parsePageInput('0').ok).toBe(false);
    expect(parsePageInput('1-5000').ok).toBe(false);
  });

  it('formatiert Seitenbereiche kompakt', () => {
    expect(formatPages([24, 25])).toBe('S. 24–25');
    expect(formatPages([1, 2, 5])).toBe('S. 1–2, 5');
    expect(formatPages([26])).toBe('S. 26');
    expect(formatPages([])).toBe('');
  });
});

describe('Zeitschätzung', () => {
  const a = assignment('a', [1]);

  it('Standardangebote 15/30/45/60, weitere 15er-Schritte bis 180', () => {
    expect(ESTIMATE_OPTIONS).toEqual([15, 30, 45, 60]);
    expect(ALL_ESTIMATE_OPTIONS[0]).toBe(15);
    expect(ALL_ESTIMATE_OPTIONS.at(-1)).toBe(180);
    expect(ALL_ESTIMATE_OPTIONS).toHaveLength(12);
  });

  it('setzt gültige Werte und lehnt ungültige ab', () => {
    const p = pkgOf(a, 'p', [1], { estimatedAt: null, plannedMinutes: 15 });
    expect(isEstimated(p)).toBe(false);
    expect(packageMinutes(p)).toBeNull();
    const r = setPlannedMinutes(p, 45, T1);
    expect(r.ok && r.pkg).toMatchObject({ plannedMinutes: 45, estimatedAt: T1 });
    expect(r.ok && packageMinutes(r.pkg)).toBe(45);
    for (const bad of [0, 10, 20, 195, 240, -15, 22.5]) expect(setPlannedMinutes(p, bad, T1).ok).toBe(false);
    expect(setPlannedMinutes(p, 180, T1).ok).toBe(true);
  });

  it('ältere Datensätze ohne Feld estimatedAt gelten als eingeschätzt', () => {
    const legacy = pkgOf(a, 'p', [1], { plannedMinutes: 30 });
    delete (legacy as { estimatedAt?: unknown }).estimatedAt;
    expect(isEstimated(legacy)).toBe(true);
    expect(packageMinutes(legacy)).toBe(30);
  });
});

describe('Status', () => {
  const a = assignment('a', [1]);
  it('geschafft setzt completedAt, Zurücksetzen leert es', () => {
    const p = pkgOf(a, 'p', [1]);
    const started = setStatus(p, 'angefangen', T0);
    expect(started).toMatchObject({ status: 'angefangen', completedAt: null });
    const done = setStatus(started, 'geschafft', T1);
    expect(done).toMatchObject({ status: 'geschafft', completedAt: T1 });
    expect(setStatus(done, 'geschafft', '2026-12-09T00:00:00.000Z')).toBe(done);
    expect(setStatus(done, 'offen', T1)).toMatchObject({ status: 'offen', completedAt: null });
  });

  it('der Kalender liest den Status vom Paket (eine Quelle der Wahrheit)', () => {
    const p = pkgOf(a, 'p', [1], { status: 'geschafft' });
    expect(statusForEvent({ packageRef: { type: 'assignmentPackage', id: 'p' } }, [p])).toBe('geschafft');
    expect(statusForEvent({ packageRef: null }, [p])).toBeNull();
  });
});

describe('Fortschrittstexte', () => {
  const ma = assignment('ma', [1, 2, 3, 4, 5]);
  const maFrei = assignment('ma-frei', [9], { required: false, sourceTaskId: '2026-KW49-MA-02' });
  const de = assignment('de', [18, 19], { subject: 'Deutsch', sourceTaskId: '2026-KW49-DE-01' });

  it('Pluralformen und Komposita', () => {
    expect(subjectPackageNoun('Mathematik', 'dativPlural')).toBe('Mathepaketen');
    expect(subjectPackageNoun('Deutsch', 'plural')).toBe('Deutschpakete');
    expect(subjectPackageNoun('Deutsch', 'singular')).toBe('Deutschpaket');
    expect(subjectPackageNoun('Sachunterricht', 'plural')).toBe('Sachunterricht-Pakete');
    expect(subjectPackageNoun('Sachunterricht', 'singular')).toBe('Sachunterricht-Paket');
  });

  it('„3 von 5 Mathepaketen geschafft“, „Noch 2 Deutschpakete offen“', () => {
    const packages = [
      ...[1, 2, 3, 4, 5].map((n, i) => pkgOf(ma, `ma${n}`, [n], { order: i, status: i < 3 ? 'geschafft' : i === 3 ? 'angefangen' : 'offen' })),
      pkgOf(de, 'de1', [18], { order: 0 }),
      pkgOf(de, 'de2', [19], { order: 1 }),
    ];
    const progress = computeWeekProgress(packages, [ma, de]);
    const math = progress.bySubject.find((s) => s.subject === 'Mathematik')!;
    const german = progress.bySubject.find((s) => s.subject === 'Deutsch')!;
    expect(doneOfTotalText('Mathematik', math.required)).toBe('3 von 5 Mathepaketen geschafft');
    expect(remainingText('Deutsch', german.required)).toBe('Noch 2 Deutschpakete offen');
    expect(remainingText('Mathematik', math.required)).toBe('Noch 2 Mathepakete offen');
    expect(weekRequiredText(progress)).toBe('Noch 2 Pflichtaufgaben offen');
  });

  it('Singular und „alle geschafft“', () => {
    const one = computeWeekProgress([pkgOf(de, 'de1', [18, 19], { status: 'offen' })], [de]);
    expect(remainingText('Deutsch', one.required)).toBe('Noch 1 Deutschpaket offen');
    expect(doneOfTotalText('Deutsch', one.required)).toBe('0 von 1 Deutschpaket geschafft');
    const done = computeWeekProgress([pkgOf(de, 'de1', [18], { status: 'geschafft' }), pkgOf(de, 'de2', [19], { status: 'geschafft', order: 1 })], [de]);
    expect(remainingText('Deutsch', done.required)).toBe('Alle 2 Deutschpakete geschafft');
    expect(weekRequiredText(done)).toBe(ALL_REQUIRED_DONE_TEXT);
  });

  it('freiwillige Pakete beeinflussen den Pflichtstatus nicht und werden getrennt gezählt', () => {
    const required = [pkgOf(ma, 'ma1', [1, 2, 3, 4, 5], { status: 'geschafft' })];
    const optionalOpen = [pkgOf(maFrei, 'frei', [9], { required: false, status: 'offen' })];
    const p1 = computeWeekProgress([...required, ...optionalOpen], [ma, maFrei]);
    expect(weekRequiredText(p1)).toBe('Alle Pflichtaufgaben dieser Woche bearbeitet');
    expect(p1.required).toEqual({ total: 1, geschafft: 1, angefangen: 0, offen: 0 });
    expect(p1.optional).toEqual({ total: 1, geschafft: 0, angefangen: 0, offen: 1 });
    expect(optionalText(p1.optional)).toBe('0 von 1 freiwilligen Paket geschafft');

    // Freiwilliges geschafft, Pflicht offen → Pflicht bleibt offen
    const p2 = computeWeekProgress(
      [pkgOf(ma, 'ma1', [1, 2, 3, 4, 5]), pkgOf(maFrei, 'frei', [9], { required: false, status: 'geschafft' })],
      [ma, maFrei],
    );
    expect(weekRequiredText(p2)).toBe('Noch 1 Pflichtaufgabe offen');
    expect(optionalText(p2.optional)).toBe('1 von 1 freiwilligen Paket geschafft');
  });

  it('Texte nennen nie Prozent, Seiten- oder Minutensummen; keine Daten → keine Aussage', () => {
    const big = pkgOf(ma, 'big', [1, 2, 3, 4], { status: 'geschafft', plannedMinutes: 120 });
    const small = pkgOf(ma, 'small', [5], { status: 'offen', order: 1, plannedMinutes: 15 });
    const p = computeWeekProgress([big, small], [ma]);
    const texts = [doneOfTotalText('Mathematik', p.required), remainingText('Mathematik', p.required), weekRequiredText(p)];
    expect(texts).toEqual(['1 von 2 Mathepaketen geschafft', 'Noch 1 Mathepaket offen', 'Noch 1 Pflichtaufgabe offen']);
    for (const t of texts) expect(t).not.toMatch(/%|Prozent|Seite|Minute|super|toll/i);
    expect(weekRequiredText(computeWeekProgress([], []))).toBeNull();
    expect(doneOfTotalText('Mathematik', { total: 0, geschafft: 0, angefangen: 0, offen: 0 })).toBeNull();
  });

  it('gestrichene Aufgaben zählen nicht mit', () => {
    const gone = assignment('weg', [1], { withdrawn: { weekId: 'x', revision: 2, at: T1 } });
    const p = computeWeekProgress([pkgOf(gone, 'g', [1])], [gone]);
    expect(p.required.total).toBe(0);
    expect(weekRequiredText(p)).toBeNull();
  });
});

describe('Fächer', () => {
  const existing: Subject = {
    id: 'fach:1',
    schemaVersion: SCHEMA_VERSIONS.subject,
    createdAt: T0,
    updatedAt: T0,
    name: 'Mathe',
    shortName: 'MA',
    color: '--color-lilac',
    icon: null,
    importNames: ['Mathematik'],
    archived: false,
  };

  it('legt nur fehlende Fächer an, Name wie im Plan, Kürzel aus der Aufgaben-ID, rotierende Farben', () => {
    const created = planMissingSubjects(
      [existing],
      [
        assignment('a', [], { subject: 'Mathematik' }),
        assignment('b', [], { subject: 'Deutsch', sourceTaskId: '2026-KW49-DE-01' }),
        assignment('c', [], { subject: ' deutsch ', sourceTaskId: null }),
        assignment('d', [], { subject: 'Sachunterricht', sourceTaskId: '2026-KW49-SU-01' }),
      ],
      T1,
      counterIds(),
    );
    expect(created.map((s) => [s.name, s.shortName, s.color])).toEqual([
      ['Deutsch', 'DE', '--color-sky'],
      ['Sachunterricht', 'SU', '--color-sage'],
    ]);
    expect(created.every((s) => s.icon === null && s.importNames.length === 1)).toBe(true);
  });

  it('Farben rotieren, wenn alle vergeben sind; alte Kurzformen werden verstanden', () => {
    const six = ['--color-sky', '--color-sage', '--color-butter', '--color-blossom', '--color-lilac', '--color-apricot'].map((color) => ({ color }));
    expect(nextSubjectColor(six)).toBe('--color-sky');
    expect(nextSubjectColor([...six, { color: '--color-sky' }])).toBe('--color-sage');
    expect(subjectColorVar('himmelblau')).toBe('--color-sky');
    expect(subjectColorVar('unbekannt')).toBe('--color-sky');
  });
});

describe('Gruppierung', () => {
  it('nach Fach, Pflicht und freiwillig getrennt', () => {
    const ma = assignment('ma', [1, 2]);
    const frei = assignment('frei', [9], { required: false });
    const de = assignment('de', [3], { subject: 'Deutsch' });
    const g = groupPackagesBySubject(
      [pkgOf(ma, 'm2', [2], { order: 1 }), pkgOf(ma, 'm1', [1]), pkgOf(frei, 'f', [9], { required: false }), pkgOf(de, 'd', [3])],
      [ma, frei, de],
      [],
    );
    expect(g.required.map((x) => [x.subjectName, x.items.map((i) => i.pkg.id)])).toEqual([
      ['Deutsch', ['d']],
      ['Mathematik', ['m1', 'm2']],
    ]);
    expect(g.optional.map((x) => [x.subjectName, x.items.map((i) => i.pkg.id)])).toEqual([['Mathematik', ['f']]]);
  });
});

describe('Manuelle Aufgabe (rein)', () => {
  const c = { now: T1, today: WEDNESDAY, makeId: counterIds() };

  it('baut eine Aufgabe mit Seiten aus Text und Woche aus dem Abgabedatum', () => {
    const r = buildManualAssignment({ subject: ' Englisch ', description: 'Vokabeln', pages: '24-27, 30', dueDate: '2026-12-08' }, c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.assignment).toMatchObject({
      source: 'manual',
      sourceTaskId: null,
      subject: 'Englisch',
      pages: [24, 25, 26, 27, 30],
      required: true,
      weekId: '2026-KW50',
      revision: 0,
      material: null,
    });
    expect(r.assignment.id.startsWith('manuell:')).toBe(true);
  });

  it('ohne Abgabedatum: aktuelle Woche; Fehler werden pro Feld freundlich gemeldet', () => {
    const r = buildManualAssignment({ subject: 'Kunst', description: 'Bild malen' }, c);
    expect(r.ok && r.assignment.weekId).toBe('2026-KW49');
    const bad = buildManualAssignment({ subject: '', pages: 'abc', dueDate: '2026-02-30' }, c);
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.errors.map((e) => e.field).sort()).toEqual(['description', 'dueDate', 'pages', 'subject']);
  });
});
