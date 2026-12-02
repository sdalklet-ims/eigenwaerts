import { describe, expect, it } from 'vitest';
import {
  EXAM_REFLECTION_ORDER,
  EXAM_REFLECTION_QUESTIONS,
  FOLLOW_UP_OFFER,
  PACKAGE_IDEA_EXAMPLES,
  PROMPT_UNKNOWN_TOPICS,
  SELF_ASSESSMENT_HINT,
  SELF_ASSESSMENT_OPTIONS,
  SELF_ASSESSMENT_QUESTION,
  addSelfAssessment,
  applyLocalAdditions,
  buildExamCalendarItems,
  buildExamOverview,
  buildExamPackage,
  buildManualExam,
  buildPackagesForTopics,
  effectiveNotes,
  effectiveTime,
  effectiveTimeSource,
  effectiveTopics,
  examConflictView,
  examDayText,
  examMarkPlacement,
  examPackageBlockInfo,
  examProgressCounts,
  examProgressText,
  examWhenLine,
  followUpOffer,
  formatExamDate,
  hasKnownTopics,
  isReflectionDue,
  mergeExamReflection,
  planExamPackagePlacement,
  recallHints,
  renameExamPackage,
  reorderExamPackages,
  setExamPackageEstimate,
  setExamPackageStatus,
  shadowedLocalTime,
  splitExams,
  updateManualExam,
  type ExamConflict,
} from '../../src/features/exams/logic';
import { DEFAULT_DAY_BOUNDS } from '../../src/features/calendar/logic';
import { SCHEMA_VERSIONS, type ExamLearningPackage, type ExamReflection } from '../../src/types';
import { makeExamPackage } from '../helpers';
import { EX_MA, MONDAY_KW50, T0, T1, TODAY, counterIds, examOf, hort, school } from './fixtures';

const ctx = () => ({ now: T1, makeId: counterIds() });

describe('Datumstexte (sachlich, ohne Druck)', () => {
  it('in n Tagen / morgen / heute / war am …', () => {
    expect(formatExamDate('2026-12-11')).toBe('Fr 11. Dez');
    expect(examDayText('2026-12-11', TODAY)).toBe('in 9 Tagen');
    expect(examDayText('2026-12-03', TODAY)).toBe('morgen');
    expect(examDayText(TODAY, TODAY)).toBe('heute');
    expect(examDayText('2026-12-11', '2026-12-14')).toBe('war am Fr 11. Dez');
    expect(examWhenLine('2026-12-11', null, TODAY)).toBe('Fr 11. Dez · in 9 Tagen');
    expect(examWhenLine('2026-12-11', '08:00', TODAY)).toBe('Fr 11. Dez · 08:00 Uhr · in 9 Tagen');
    for (const d of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-30', '2026-11-01']) {
      expect(examDayText(d, TODAY)).not.toMatch(/nur noch|schnell|beeil/i);
    }
  });
});

describe('Abfragen', () => {
  it('teilt in kommend/vergangen, zurückgezogene fehlen, Reflexion fällig nur ohne Reflexion', () => {
    const past = examOf({ id: 'alt', date: '2026-11-20', title: 'Sachkundetest' });
    const withdrawn = examOf({ id: 'weg', withdrawn: { weekId: 'x', revision: 2, at: T0 } });
    const later = examOf({ id: 'später', date: '2026-12-16', title: 'Diktat' });
    const split = splitExams([later, past, withdrawn, examOf()], TODAY);
    expect(split.upcoming.map((e) => e.id)).toEqual([EX_MA, 'später']);
    expect(split.past.map((e) => e.id)).toEqual(['alt']);
    expect(isReflectionDue(past, TODAY, [])).toBe(true);
    expect(isReflectionDue(past, TODAY, [{ examId: 'alt' }])).toBe(false);
    expect(isReflectionDue(examOf(), TODAY, [])).toBe(false);
    const overview = buildExamOverview([later, past, examOf()], TODAY, [makeExamPackage('p1', EX_MA, 'geschafft'), makeExamPackage('p2', EX_MA)], []);
    expect(overview.upcoming[0]?.progressText).toBe('1 von 2 Lernpaketen geschafft');
    expect(overview.upcoming[1]?.progressText).toBeNull();
    expect(overview.reflectionDueIds).toEqual(['alt']);
    expect(overview.past[0]?.reflection).toBe('eingeladen');
  });

  it('Fortschritt nur als Zahl', () => {
    expect(examProgressText(examProgressCounts([]))).toBeNull();
    expect(examProgressText({ total: 3, geschafft: 2, angefangen: 1, offen: 0 })).toBe('2 von 3 Lernpaketen geschafft');
    expect(examProgressText({ total: 1, geschafft: 0, angefangen: 0, offen: 1 })).toBe('0 von 1 Lernpaket geschafft');
  });
});

describe('Effektive Werte und lokale Ergänzungen (nichts erfinden)', () => {
  it('(15) ohne Uhrzeit bleibt die Uhrzeit null', () => {
    const exam = examOf();
    expect(effectiveTime(exam)).toBeNull();
    expect(effectiveTimeSource(exam)).toBeNull();
    expect(examMarkPlacement(exam)).toBeNull();
    expect(effectiveNotes(exam)).toEqual({ plan: null, own: null });
  });

  it('ergänzt Uhrzeit/Themen/Hinweis lokal, ohne den Import zu ändern', () => {
    const exam = examOf();
    const r = applyLocalAdditions(exam, { time: '08:15', topics: ['Geometrie', 'einmaleins', ' '], notes: 'Lineal mitnehmen' }, T1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.exam.time).toBeNull();
    expect(r.exam.topics).toEqual(exam.topics);
    expect(r.exam.local).toEqual({ time: '08:15', topics: ['Geometrie'], notes: 'Lineal mitnehmen', updatedAt: T1 });
    expect(effectiveTime(r.exam)).toBe('08:15');
    expect(effectiveTimeSource(r.exam)).toBe('eigene');
    expect(effectiveTopics(r.exam)).toEqual(['Einmaleins', 'Division mit Rest', 'Geometrie']);
    expect(effectiveNotes(r.exam)).toEqual({ plan: null, own: 'Lineal mitnehmen' });
  });

  it('Uhrzeit aus dem Plan wird nie überschrieben; abweichende eigene bleibt nur als Hinweis', () => {
    const withPlanTime = examOf({ time: '09:00' });
    const r = applyLocalAdditions(withPlanTime, { time: '08:00' }, T1);
    expect(r.ok).toBe(false);
    const shadow = examOf({ time: '09:00', local: { time: '08:00', topics: [], notes: null, updatedAt: T0 } });
    expect(effectiveTime(shadow)).toBe('09:00');
    expect(shadowedLocalTime(shadow)).toBe('08:00');
    expect(applyLocalAdditions(examOf(), { time: '25:00' }, T1).ok).toBe(false);
    expect(applyLocalAdditions(examOf({ source: 'manual' }), { time: '08:00' }, T1).ok).toBe(false);
  });

  it('manuelle Klassenarbeit: Pflichtangaben, Woche aus Datum, Uhrzeit optional', () => {
    const bad = buildManualExam({ subject: '', date: '2026-02-30', title: '' }, ctx());
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.map((e) => e.field).sort()).toEqual(['date', 'subject', 'title']);
    const ok = buildManualExam({ subject: 'Englisch', date: '2026-12-17', title: 'Vokabeltest' }, ctx());
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.exam).toMatchObject({ source: 'manual', weekId: '2026-KW51', time: null, topics: [], revision: 0 });
    const edited = updateManualExam(ok.exam, { time: '10:00', topics: ['Farben'] }, T1);
    expect(edited.ok && edited.exam).toMatchObject({ time: '10:00', topics: ['Farben'] });
  });
});

describe('Lernpakete', () => {
  it('frei benannt, nur bekannte Themen, 15er-Schritte, ohne Schätzung nicht eingeschätzt', () => {
    const exam = examOf();
    const p = buildExamPackage(exam, { title: '  Einmaleins   wiederholen ' }, 0, ctx());
    expect(p.ok && p.pkg).toMatchObject({ title: 'Einmaleins wiederholen', estimatedAt: null, topics: [], status: 'offen' });
    expect(buildExamPackage(exam, { title: 'x', topics: ['Brüche'] }, 0, ctx()).ok).toBe(false);
    expect(buildExamPackage(exam, { title: 'x', topics: ['einmaleins'] }, 0, ctx())).toMatchObject({ ok: true, pkg: { topics: ['Einmaleins'] } });
    expect(buildExamPackage(exam, { title: 'x', plannedMinutes: 20 }, 0, ctx()).ok).toBe(false);
    expect(buildExamPackage(exam, { title: 'x', plannedMinutes: 45 }, 0, ctx())).toMatchObject({ ok: true, pkg: { plannedMinutes: 45, estimatedAt: T1 } });
    expect(buildExamPackage(exam, { title: '' }, 0, ctx()).ok).toBe(false);
  });

  it('Fall A: Pakete nur aus vom Kind gewählten Themen; Fall B: Frage, Beispiele nur als Konstanten', () => {
    const exam = examOf();
    const none = buildPackagesForTopics(exam, [], [], ctx());
    expect(none).toEqual({ ok: true, packages: [] });
    const two = buildPackagesForTopics(exam, ['Division mit Rest'], [makeExamPackage('alt', EX_MA)], ctx());
    expect(two.ok && two.packages.map((p) => [p.title, p.topics, p.order])).toEqual([['Division mit Rest', ['Division mit Rest'], 1]]);
    expect(hasKnownTopics(examOf({ topics: [] }))).toBe(false);
    expect(PROMPT_UNKNOWN_TOPICS).toBe('Was möchtest du für diese Arbeit üben?');
    expect(PACKAGE_IDEA_EXAMPLES).toContain('Einmaleins wiederholen');
    expect(PACKAGE_IDEA_EXAMPLES).toContain('Mich abfragen lassen');
  });

  it('umbenennen, Schätzung, Status mit completedAt, Reihenfolge', () => {
    const pkg: ExamLearningPackage = { ...makeExamPackage('p1', EX_MA), estimatedAt: null };
    expect(renameExamPackage(pkg, 'Neu', T1)).toMatchObject({ ok: true, pkg: { title: 'Neu' } });
    expect(setExamPackageEstimate(pkg, 50, T1).ok).toBe(false);
    expect(setExamPackageEstimate(pkg, 60, T1)).toMatchObject({ ok: true, pkg: { plannedMinutes: 60, estimatedAt: T1 } });
    const done = setExamPackageStatus(pkg, 'geschafft', T1);
    expect(done).toMatchObject({ ok: true, pkg: { status: 'geschafft', completedAt: T1 } });
    if (done.ok) expect(setExamPackageStatus(done.pkg, 'angefangen', T1)).toMatchObject({ ok: true, pkg: { completedAt: null } });
    const a = makeExamPackage('a', EX_MA);
    const b = { ...makeExamPackage('b', EX_MA), order: 1 };
    const r = reorderExamPackages([a, b], EX_MA, ['b', 'a'], T1);
    expect(r.ok && r.packages.map((p) => [p.id, p.order])).toEqual([
      ['b', 0],
      ['a', 1],
    ]);
    expect(reorderExamPackages([a, b], EX_MA, ['b'], T1).ok).toBe(false);
  });
});

describe('Kalender (rein)', () => {
  it('(15) Tageshinweis ohne Uhrzeit, Zeitmarke mit Uhrzeit, keine erfundene Dauer', () => {
    const exams = [
      examOf(),
      examOf({ id: 'de', date: '2026-12-08', time: '10:00', title: 'Diktat', subject: 'Deutsch' }),
      examOf({ id: 'weg', date: '2026-12-09', withdrawn: { weekId: 'x', revision: 2, at: T0 } }),
      examOf({ id: 'anders', date: '2026-12-18' }),
    ];
    const items = buildExamCalendarItems(exams, MONDAY_KW50);
    expect(items).toEqual([
      expect.objectContaining({ examId: 'de', dayIndex: 1, time: '10:00', kind: 'zeitmarke' }),
      expect.objectContaining({ examId: EX_MA, dayIndex: 4, time: null, kind: 'tageshinweis', label: expect.stringContaining('Uhrzeit noch unbekannt') }),
    ]);
    for (const item of items) expect(Object.keys(item)).not.toContain('endTime');
    expect(examMarkPlacement(exams[1]!)).toMatchObject({ startTime: '10:00', endTime: '10:15', collisionClass: 'exklusiv' });
  });

  it('Paket braucht Schätzung, darf in den Hort, nicht in die Schule, nicht auf die Zeitmarke, nicht nach der Arbeit', () => {
    const exam = examOf({ time: '10:00', date: '2026-12-08' });
    const marks = [examMarkPlacement(exam)!];
    const day = '2026-12-07';
    const input = (date: string, startTime: string) => ({
      date,
      startTime,
      existing: [school(day), hort(day), school('2026-12-08', '11:00', '13:00')],
      horts: [hort(day)],
      bounds: DEFAULT_DAY_BOUNDS,
    });
    const unestimated: ExamLearningPackage = { ...makeExamPackage('p', exam.id), estimatedAt: null };
    expect(planExamPackagePlacement(unestimated, exam, input(day, '14:00'), marks, T1, counterIds())).toMatchObject({ ok: false, reason: 'needs_estimate' });
    const pkg: ExamLearningPackage = { ...makeExamPackage('p', exam.id), estimatedAt: T0 };
    const inHort = planExamPackagePlacement(pkg, exam, input(day, '14:00'), marks, T1, counterIds());
    expect(inHort).toMatchObject({ ok: true, event: { kind: 'lernen', collisionClass: 'aufgabe', hortContainerId: `hort:${day}`, packageRef: { type: 'examLearningPackage', id: 'p' }, endTime: '14:30' } });
    expect(planExamPackagePlacement(pkg, exam, input(day, '09:00'), marks, T1, counterIds())).toMatchObject({ ok: false, reason: 'overlaps_exclusive' });
    const onMark = planExamPackagePlacement(pkg, exam, input('2026-12-08', '09:45'), marks, T1, counterIds());
    expect(onMark).toMatchObject({ ok: false, reason: 'overlaps_exclusive', message: expect.stringContaining('beginnt die Arbeit') });
    expect(planExamPackagePlacement(pkg, exam, input('2026-12-08', '09:30'), marks, T1, counterIds()).ok).toBe(true);
    expect(planExamPackagePlacement(pkg, exam, input('2026-12-09', '15:00'), marks, T1, counterIds())).toMatchObject({ ok: false, reason: 'after_exam' });
  });

  it('Block-Info kommt vom Paket (Status, Titel), nicht vom Eintrag', () => {
    const pkg = makeExamPackage('p', EX_MA, 'angefangen');
    const info = examPackageBlockInfo({ packageRef: { type: 'examLearningPackage', id: 'p' } }, new Map([['p', pkg]]), new Map([[EX_MA, examOf()]]), []);
    expect(info).toMatchObject({ packageId: 'p', status: 'angefangen', title: 'Mathearbeit: Einmaleins üben' });
    expect(examPackageBlockInfo({ packageRef: { type: 'assignmentPackage', id: 'p' } }, new Map(), new Map(), [])).toBeNull();
  });
});

describe('Selbsteinschätzung', () => {
  it('Texte, überspringbar, nur ein Angebot bei 😕/😐', () => {
    expect(SELF_ASSESSMENT_QUESTION).toBe('Wie sicher fühlst du dich jetzt?');
    expect(SELF_ASSESSMENT_HINT).toBe('Das ist deine eigene Einschätzung, kein Test.');
    expect(SELF_ASSESSMENT_OPTIONS.map((o) => [o.emoji, o.value, o.label])).toEqual([
      ['😕', 1, 'Muss ich noch üben'],
      ['😐', 3, 'Kann ich teilweise'],
      ['😊', 5, 'Kann ich schon gut'],
    ]);
    const pkg = makeExamPackage('p', EX_MA);
    expect(addSelfAssessment(pkg, null, T1)).toBe(pkg);
    expect(addSelfAssessment(pkg, 3, T1).selfAssessments).toEqual([{ value: 3, at: T1 }]);
    expect(followUpOffer(1)).toEqual(FOLLOW_UP_OFFER);
    expect(followUpOffer(3)?.text).toBe('Möchtest du noch eine Lerneinheit einplanen?');
    expect(followUpOffer(5)).toBeNull();
    expect(followUpOffer(null)).toBeNull();
  });
});

describe('Prüfungsreflexion (rein)', () => {
  it('Fragen mit IDs, keine Noten', () => {
    expect(EXAM_REFLECTION_ORDER).toHaveLength(6);
    expect(EXAM_REFLECTION_QUESTIONS.helpedOptions.options.map((o) => o.label)).toEqual([
      'Mein Lernplan',
      'Kleine Lernpakete',
      'Wiederholen',
      'Gemeinsam üben',
      'Übungsaufgaben',
      'Pausen',
      'Etwas anderes',
    ]);
    expect(EXAM_REFLECTION_QUESTIONS.nextTimeChoice.options).toHaveLength(6);
    expect(JSON.stringify(EXAM_REFLECTION_QUESTIONS)).not.toMatch(/Note|Punkte|bestanden/);
  });

  it('erst ab dem Tag der Arbeit, ergänzt idempotent, Freitext nur mit „Etwas anderes“', () => {
    const exam = examOf();
    expect(mergeExamReflection(undefined, exam, { feltPrepared: 3 }, TODAY, T1).ok).toBe(false);
    const first = mergeExamReflection(undefined, exam, { feltPrepared: 3, helpedOptions: ['pausen', 'anderes'], helpedOtherText: ' Musik ' }, '2026-12-11', T1);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.reflection).toMatchObject({ id: `pruefungsreflexion:${EX_MA}`, feltPrepared: 3, helpedOptions: ['pausen', 'anderes'], helpedOtherText: 'Musik', date: '2026-12-11' });
    const same = mergeExamReflection(first.reflection, exam, {}, '2026-12-12', '2026-12-12T09:00:00.000Z');
    expect(same.ok && same.changed).toBe(false);
    const more = mergeExamReflection(first.reflection, exam, { nextTimeChoice: 'frueher-anfangen', helpedOptions: ['pausen'] }, '2026-12-12', T1);
    expect(more.ok && more.reflection).toMatchObject({ feltPrepared: 3, nextTimeChoice: 'frueher-anfangen', helpedOtherText: null });
    expect(mergeExamReflection(first.reflection, exam, { planHelped: 'super' as never }, '2026-12-12', T1).ok).toBe(false);
  });
});

describe('Rückgriff (rein)', () => {
  const refl = (examId: string, extra: Partial<ExamReflection>): ExamReflection => ({
    id: `r-${examId}`,
    schemaVersion: SCHEMA_VERSIONS.examReflection,
    createdAt: T0,
    updatedAt: T0,
    examId,
    date: '2026-11-20',
    feltPrepared: null,
    whatHelped: null,
    nextTime: null,
    ...extra,
  });

  it('ohne Daten leer; sonst nur aus eigenen Angaben', () => {
    expect(recallHints([], [examOf()])).toEqual([]);
    expect(recallHints([refl('alt', { feltPrepared: 1 })], [examOf({ id: 'alt' })])).toEqual([]);
    const exams = [examOf({ id: 'alt', date: '2026-11-20' }), examOf({ id: 'de', subject: 'Deutsch', date: '2026-11-25' })];
    const reflections = [
      refl('alt', { nextTimeChoice: 'frueher-anfangen', helpedOptions: ['kleine-pakete', 'wiederholen'] }),
      refl('de', { nextTimeChoice: 'weiss-nicht' }),
    ];
    expect(recallHints(reflections, exams, { subject: 'mathematik' }).map((h) => h.text)).toEqual([
      'Letztes Mal wolltest du früher anfangen. Möchtest du das dieses Mal ausprobieren?',
      'Letztes Mal hast du gesagt, das hat dir geholfen: kleine Lernpakete und Wiederholen.',
    ]);
    // Neueste Angabe („weiß ich noch nicht“) → kein Hinweis zu „nächstes Mal“, aber keine Erfindung.
    expect(recallHints(reflections, exams).map((h) => h.kind)).toEqual(['hat-geholfen']);
  });
});

describe('Konflikt-Texte', () => {
  it('beschreibt Datum/Uhrzeit/Themen freundlich und nennt eigene Ergänzungen', () => {
    const current = examOf({ local: { time: '07:45', topics: [], notes: null, updatedAt: T0 } });
    const incoming = examOf({ date: '2026-12-10', time: '08:00', topics: ['Einmaleins', 'Geometrie'] });
    const conflict: ExamConflict = {
      id: 'k',
      schemaVersion: 1,
      createdAt: T0,
      updatedAt: T0,
      weekId: '2026-KW50',
      revision: 2,
      targetId: EX_MA,
      status: 'offen',
      resolvedAt: null,
      message: '',
      affectedPackageIds: ['p'],
      hasProgress: true,
      kind: 'pruefung-geaendert',
      changedFields: ['date', 'time', 'topics'],
      current,
      incoming,
    };
    const view = examConflictView(conflict);
    expect(view.changes.map((c) => c.text)).toEqual([
      'Neues Datum: Do 10. Dez (vorher Fr 11. Dez)',
      'Neue Uhrzeit: 08:00 Uhr (vorher keine Angabe)',
      'Neue Themen: Geometrie',
      'Nicht mehr dabei: Division mit Rest',
    ]);
    expect(view.localNote).toContain('07:45');
    expect(view.packageNote).toBe('Deine Lernpakete und deine Planung bleiben, wie sie sind.');
    expect(view.heading).not.toMatch(/KW|Revision/);
  });
});
