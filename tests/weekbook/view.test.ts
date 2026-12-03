// Abbildung Wochenbuch-Logik → View-Modelle (weekbook/state/view.ts). Rein, Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import type { LearningProfileSnapshot, PersonalInsight, WeeklyReflection } from '../../src/types';
import { saveDailyReflection, setItemStatus } from '../../src/features/daily/services';
import { loadWeekReview, loadWeekbookWeek, saveWeeklyReflection } from '../../src/features/weekbook/services';
import {
  buildDevelopmentView,
  dueDateText,
  examWhenText,
  packageMinutesText,
  packageWhenText,
  shortDayText,
  type MiniDay,
  type WeekbookAssignment,
  type WeekbookSummary,
} from '../../src/features/weekbook/logic';
import {
  EXAM_MARK_MINUTES,
  applyNextWeekChange,
  assignmentStatus,
  assignmentTaskViews,
  dailyAnswerViews,
  developmentGroupViews,
  emptyMiniCalendar,
  eventBlockKind,
  examViews,
  insightViews,
  miniCalendarView,
  nextWeekAnswer,
  nextWeekChoiceOptions,
  nextWeekChoiceValue,
  ratingToSmileyValue,
  reviewView,
  smileyChoiceOptions,
  smileyValueToRating,
  weekCardView,
  weeklyAnswerViews,
} from '../../src/features/weekbook/state/view';
import { WEEKLY_REFLECTION_QUESTIONS } from '../../src/features/weekbook/logic';
import { KW49, PKG_MA, WED, expectFriendly, opts, planWednesday, seed } from '../daily/fixtures';

// ------------------------------------------------------------------ Hilfen
const T = '2026-11-20T07:00:00.000Z';

function day(weekday: number, blocks: MiniDay['blocks'] = [], exams: MiniDay['exams'] = []): MiniDay {
  const labels = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  return { date: `2026-11-${String(22 + weekday).padStart(2, '0')}`, weekday, label: labels[weekday - 1] ?? '', blocks, exams };
}

function block(id: string, type: 'termin' | 'hort' | 'paket', start: string, end: string, extra: Partial<MiniDay['blocks'][number]> = {}): MiniDay['blocks'][number] {
  return {
    id,
    type,
    kind: type === 'hort' ? 'hort' : type === 'paket' ? 'aufgabe' : 'schule',
    title: id,
    startTime: start,
    endTime: end,
    subjectName: null,
    colorVar: null,
    category: type === 'paket' ? 'hausaufgabe' : null,
    status: type === 'paket' ? 'offen' : null,
    required: null,
    hortId: null,
    ...extra,
  };
}

const WEEK = [1, 2, 3, 4, 5, 6, 7].map((d) => day(d));

function summary(extra: Partial<WeekbookSummary> = {}): WeekbookSummary {
  return {
    weekId: '2026-KW48',
    title: 'KW 48 · 23. Nov – 29. Nov',
    monday: '2026-11-23',
    sunday: '2026-11-29',
    status: 'vergangen',
    requiredDone: 1,
    requiredTotal: 2,
    optionalDone: 0,
    optionalTotal: 1,
    examCount: 0,
    dailyReflectionCount: 0,
    hasWeeklyReflection: true,
    lines: ['1 von 2 Pflichtaufgaben geschafft', '0 von 1 freiwilligen Aufgabe geschafft'],
    ...extra,
  };
}

function weekly(extra: Partial<WeeklyReflection>): WeeklyReflection {
  return { id: 'wochenreflexion:2026-KW48', schemaVersion: 1, createdAt: T, updatedAt: T, weekId: '2026-KW48', mood: null, proudOf: null, wasHard: null, nextWeekIdea: null, ...extra };
}

// ------------------------------------------------------------------ Miniatur
describe('Wochenminiatur', () => {
  it('Mo–Fr immer, Wochenende nur mit Einträgen; Zeitraum auf ganze Stunden', () => {
    const days = WEEK.map((d) =>
      d.weekday === 1 ? { ...d, blocks: [block('schule', 'termin', '08:00', '13:00'), block('hort', 'hort', '13:00', '16:00')] } : d,
    );
    const v = miniCalendarView(days);
    expect(v.dayLabels).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr']);
    expect(v.fromMinute).toBe(8 * 60);
    expect(v.toMinute).toBe(16 * 60);
    expect(v.blocks.map((b) => [b.id, b.kind, b.column])).toEqual([
      ['schule', 'schule', 0],
      ['hort', 'hort', 0],
    ]);

    const withSunday = miniCalendarView(WEEK.map((d) => (d.weekday === 7 ? { ...d, blocks: [block('ausflug', 'termin', '10:00', '11:00', { kind: 'freizeit' })] } : d)));
    expect(withSunday.dayLabels).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(withSunday.blocks[0]).toMatchObject({ column: 6, kind: 'freizeit' });
    // kurzer Zeitraum wird auf mindestens 4 Stunden gestreckt
    expect(withSunday.toMinute - withSunday.fromMinute).toBe(4 * 60);
  });

  it('Pakete mit Fachfarbe und Haken nur wenn geschafft; Lernpakete als „lernen“', () => {
    const days = WEEK.map((d) =>
      d.weekday === 3
        ? {
            ...d,
            blocks: [
              block('p1', 'paket', '14:00', '14:30', { colorVar: '--color-blossom', status: 'geschafft' }),
              block('p2', 'paket', '15:00', '15:30', { colorVar: '--color-sky', status: 'angefangen', category: 'lernpaket', kind: 'lernen' }),
              block('t1', 'termin', '16:30', '17:30', { kind: 'sport', colorVar: '--color-sky' }),
            ],
          }
        : d,
    );
    const v = miniCalendarView(days);
    expect(v.blocks).toEqual([
      { id: 'p1', column: 2, startMinute: 840, endMinute: 870, kind: 'aufgabe', colorVar: '--color-blossom', done: true },
      { id: 'p2', column: 2, startMinute: 900, endMinute: 930, kind: 'lernen', colorVar: '--color-sky' },
      { id: 't1', column: 2, startMinute: 990, endMinute: 1050, kind: 'fest' },
    ]);
  });

  it('Klassenarbeiten nur mit bekannter Uhrzeit, als kurze Marke ab Beginn – nie erfunden', () => {
    const days = WEEK.map((d) =>
      d.weekday === 4
        ? {
            ...d,
            exams: [
              { id: 'EX-1', title: 'Test', subjectName: 'Mathe', time: '10:00' },
              { id: 'EX-2', title: 'Ohne Zeit', subjectName: 'Deutsch', time: null },
            ],
          }
        : d,
    );
    const v = miniCalendarView(days);
    expect(v.blocks).toEqual([{ id: 'arbeit:EX-1', column: 3, startMinute: 600, endMinute: 600 + EXAM_MARK_MINUTES, kind: 'pruefung' }]);
  });

  it('Terminarten werden ruhig zugeordnet', () => {
    expect(eventBlockKind('schule')).toBe('schule');
    expect(eventBlockKind('tanzen')).toBe('fest');
    expect(eventBlockKind('spielen')).toBe('freizeit');
    expect(eventBlockKind('sonstiges')).toBe('persoenlich');
    expect(eventBlockKind('lernen')).toBe('lernen');
  });

  it('leere Miniatur und Wochenkarte', () => {
    expect(miniCalendarView(WEEK)).toEqual(emptyMiniCalendar());
    const card = weekCardView(summary(), null);
    expect(card).toEqual({
      id: '2026-KW48',
      title: 'KW 48 · 23. Nov – 29. Nov',
      lines: ['1 von 2 Pflichtaufgaben geschafft', '0 von 1 freiwilligen Aufgabe geschafft'],
      hasReflection: true,
      calendar: emptyMiniCalendar(),
    });
    expect(weekCardView(summary({ status: 'laufend' }), WEEK).note).toBe('Läuft gerade');
  });
});

// ------------------------------------------------------------------ Aufgaben, Arbeiten
describe('Aufgaben und Arbeiten', () => {
  const pkg = (id: string, status: 'offen' | 'angefangen' | 'geschafft', scheduled: boolean) => ({
    id,
    title: `Paket ${id}`,
    pages: [],
    plannedMinutes: 30,
    status,
    scheduled: scheduled ? { date: '2026-11-24', startTime: '15:00', endTime: '15:30' } : null,
    completedAt: null,
  });

  it('Stand einer Aufgabe aus den Paketen', () => {
    expect(assignmentStatus([])).toBe('offen');
    expect(assignmentStatus([pkg('a', 'offen', false)])).toBe('offen');
    expect(assignmentStatus([pkg('a', 'geschafft', true), pkg('b', 'offen', false)])).toBe('angefangen');
    expect(assignmentStatus([pkg('a', 'geschafft', true)])).toBe('geschafft');
  });

  it('Aufgaben mit Paketen, Abgabe, Hinweisen (zurückgezogen, selbst eingetragen)', () => {
    const a: WeekbookAssignment = {
      id: 'a1',
      subjectName: 'Mathe',
      colorVar: '--color-sky',
      description: 'Seiten 10 bis 12',
      material: null,
      pages: [10, 11, 12],
      exercises: [],
      required: true,
      dueDate: '2026-11-27',
      source: 'manual',
      withdrawn: true,
      done: false,
      packages: [pkg('p1', 'geschafft', true), pkg('p2', 'offen', false)],
    };
    const [v] = assignmentTaskViews([a]);
    expect(v).toEqual({
      id: 'a1',
      title: 'Seiten 10 bis 12',
      subject: 'Mathe',
      subjectColorVar: '--color-sky',
      status: 'angefangen',
      required: true,
      dateLabel: 'Abgabe Fr, 27. Nov',
      notes: ['Steht nicht mehr im Wochenplan', 'Selbst eingetragen'],
      packages: [
        { id: 'p1', title: 'Paket p1', status: 'geschafft', detail: 'Di, 24. Nov · 15:00–15:30' },
        { id: 'p2', title: 'Paket p2', status: 'offen', detail: 'Nicht eingeplant · Geschätzt: 30 Min' },
      ],
    });
    const plain = assignmentTaskViews([{ ...a, dueDate: null, withdrawn: false, source: 'import', packages: [] }])[0];
    expect(plain).not.toHaveProperty('dateLabel');
    expect(plain).not.toHaveProperty('notes');
    expect(plain).not.toHaveProperty('packages');
  });

  it('Klassenarbeiten: Uhrzeit unbekannt statt erfunden', () => {
    const [e] = examViews([
      { id: 'EX', subjectName: 'Sachunterricht', title: 'Sachkundetest', date: '2026-11-26', time: null, topics: ['Wetter'], withdrawn: false, learningPackages: [pkg('l1', 'offen', true)], reflection: null },
    ]);
    expect(e).toMatchObject({ when: 'Do, 26. Nov · Uhrzeit unbekannt', topics: ['Wetter'], hasReflection: false });
    expect(e?.packages).toEqual([{ id: 'l1', title: 'Paket l1', status: 'offen', dateLabel: 'Di, 24. Nov · 15:00–15:30' }]);
    expect(examViews([{ id: 'EX', subjectName: 'Ma', title: 'T', date: '2026-11-26', time: '10:00', topics: [], withdrawn: false, learningPackages: [], reflection: null }])[0]?.when).toBe(
      'Do, 26. Nov · 10:00 Uhr',
    );
  });
});

// ------------------------------------------------------------------ Reflexionen
describe('Reflexionen', () => {
  it('Wochenreflexion: vier Fragen, eigene Worte der Fragen, unbeantwortet = null', () => {
    const v = weeklyAnswerViews(weekly({ satisfaction: 5, splitting: 1, nextWeekOptions: ['kleinere-pakete'], nextWeekOwn: 'Mehr draußen spielen' }));
    expect(v).toEqual([
      { id: 'satisfaction', question: 'Wie zufrieden bist du mit deinem Wochenplan?', answer: '😊 Zufrieden' },
      { id: 'freeTime', question: 'Hattest du genug Zeit zum Spielen und Ausruhen?', answer: null },
      { id: 'splitting', question: 'Wie hat das Aufteilen deiner Aufgaben funktioniert?', answer: '😕 Nicht so gut' },
      { id: 'nextWeek', question: 'Was möchtest du nächste Woche anders machen?', answer: 'Kleinere Aufgabenpakete machen, „Mehr draußen spielen“' },
    ]);
    // älteres Feld mood als Rückfall, nextWeekIdea als eigene Idee
    const legacy = weeklyAnswerViews(weekly({ mood: 3, nextWeekIdea: 'Früher anfangen' }));
    expect(legacy[0]?.answer).toBe('😐 Es ging');
    expect(legacy[3]?.answer).toBe('„Früher anfangen“');
    expect(weeklyAnswerViews(null)).toEqual([]);
    expect(nextWeekAnswer([], '  ')).toBeNull();
  });

  it('Smileys: Rating ↔ Auswahl (2 → 😕, 4 → 😊), eigene Beschriftungen', () => {
    expect(ratingToSmileyValue(1)).toBe('eher-nicht');
    expect(ratingToSmileyValue(2)).toBe('eher-nicht');
    expect(ratingToSmileyValue(3)).toBe('geht-so');
    expect(ratingToSmileyValue(4)).toBe('ja');
    expect(ratingToSmileyValue(null)).toBeNull();
    expect(smileyValueToRating('eher-nicht')).toBe(1);
    expect(smileyValueToRating('geht-so')).toBe(3);
    expect(smileyValueToRating('ja')).toBe(5);
    expect(smileyChoiceOptions(WEEKLY_REFLECTION_QUESTIONS.freeTime.options)).toEqual([
      { value: 'eher-nicht', symbol: '😕', label: 'Eher nicht' },
      { value: 'geht-so', symbol: '😐', label: 'Ein bisschen' },
      { value: 'ja', symbol: '😊', label: 'Ja, genug' },
    ]);
  });
});

// ------------------------------------------------------------------ Mehrfachauswahl
describe('„Was möchtest du nächste Woche anders machen?“', () => {
  const value = (selectedIds: string[], other: string | null = null, unknown = false) => ({ selectedIds, other, unknown });

  it('Liste ohne „weiß nicht“ (das hat die Liste selbst), Wert aus gespeicherter Antwort', () => {
    expect(nextWeekChoiceOptions().map((o) => o.id)).toEqual(['besser-verteilen', 'mehr-im-hort', 'mehr-zeit-einplanen', 'kleinere-pakete', 'mehr-freie-zeit', 'genauso']);
    expect(nextWeekChoiceValue(['weiss-nicht'], null, false)).toEqual(value([], null, true));
    expect(nextWeekChoiceValue(['genauso'], 'Eigene', false)).toEqual(value(['genauso'], 'Eigene'));
    expect(nextWeekChoiceValue([], null, true)).toEqual(value([], ''));
  });

  it('„Alles ungefähr genauso“ und „weiß nicht“ stehen nur allein', () => {
    let c = applyNextWeekChange([], null, value(['besser-verteilen']));
    expect(c).toMatchObject({ options: ['besser-verteilen'], optionsChanged: true, ownOpen: false });
    c = applyNextWeekChange(['besser-verteilen'], null, value(['besser-verteilen', 'genauso']));
    expect(c.options).toEqual(['genauso']);
    c = applyNextWeekChange(['genauso'], null, value(['genauso', 'kleinere-pakete']));
    expect(c.options).toEqual(['kleinere-pakete']);
    c = applyNextWeekChange(['kleinere-pakete'], 'Idee', value([], null, true));
    expect(c).toMatchObject({ options: ['weiss-nicht'], own: null, ownOpen: false, ownChanged: true });
    c = applyNextWeekChange(['weiss-nicht'], null, value(['mehr-im-hort']));
    expect(c.options).toEqual(['mehr-im-hort']);
    c = applyNextWeekChange(['weiss-nicht'], null, value([], null, false));
    expect(c.options).toEqual([]);
    c = applyNextWeekChange(['mehr-im-hort'], null, value([], null, false));
    expect(c.options).toEqual([]);
  });

  it('eigene Idee: öffnen, tippen, abwählen', () => {
    let c = applyNextWeekChange(['kleinere-pakete'], null, value(['kleinere-pakete'], ''));
    expect(c).toMatchObject({ options: ['kleinere-pakete'], own: '', ownOpen: true, optionsChanged: false, ownChanged: false });
    c = applyNextWeekChange(['kleinere-pakete'], null, value(['kleinere-pakete'], 'Draußen'));
    expect(c).toMatchObject({ own: 'Draußen', ownChanged: true });
    c = applyNextWeekChange(['kleinere-pakete'], 'Draußen', value(['kleinere-pakete'], null));
    expect(c).toMatchObject({ own: null, ownOpen: false, ownChanged: true });
  });
});

// ------------------------------------------------------------------ Entdeckungen, Entwicklung
describe('Entdeckungen und Entwicklung', () => {
  it('abgelehnte Entdeckungen werden nie gezeigt', () => {
    const insight = (id: string, status: PersonalInsight['status']): PersonalInsight => ({
      id,
      schemaVersion: 1,
      createdAt: T,
      updatedAt: T,
      text: `Text ${id}`,
      ruleId: null,
      sources: [{ type: 'selbst' }],
      status,
      decidedAt: null,
    });
    expect(insightViews([insight('a', 'vorgeschlagen'), insight('b', 'abgelehnt'), insight('c', 'geaendert')])).toEqual([
      { id: 'a', text: 'Text a', status: 'vorgeschlagen' },
      { id: 'c', text: 'Text c', status: 'geaendert' },
    ]);
  });

  it('früher/heute nur bei Antworten von zwei Tagen, mit den Worten der Frage, ohne Richtung', () => {
    const snap = (id: string, date: string, assessments: LearningProfileSnapshot['assessments']): LearningProfileSnapshot => ({
      id,
      schemaVersion: 1,
      createdAt: `${date}T10:00:00.000Z`,
      updatedAt: `${date}T10:00:00.000Z`,
      date,
      assessments,
      subjectAssessments: [],
      note: null,
    });
    expect(developmentGroupViews(buildDevelopmentView([snap('a', '2026-10-01', [{ dimension: 'dranbleiben', value: 1 }])], []))).toEqual([]);
    const view = buildDevelopmentView(
      [
        snap('a', '2026-10-01', [
          { dimension: 'dranbleiben', value: 1 },
          { dimension: 'anfangen', value: 5 },
          { dimension: 'einteilen', value: 3 },
        ]),
        snap('b', '2026-12-02', [
          { dimension: 'dranbleiben', value: 3 },
          { dimension: 'anfangen', value: 5 },
        ]),
      ],
      [],
    );
    const groups = developmentGroupViews(view);
    expect(groups.map((g) => g.id)).toEqual(['selbststaendigkeit', 'aufgabenerledigung']);
    const all = groups.flatMap((g) => g.dimensions);
    expect(all.map((d) => d.id)).toEqual(['lernen:anfangen', 'lernen:dranbleiben']);
    const dran = all.find((d) => d.id === 'lernen:dranbleiben');
    expect(dran?.note).toBe('Deine Einschätzung hat sich verändert.');
    expect(dran?.start).toEqual({ text: expect.stringMatching(/^😕 /) });
    expect(dran?.now).toEqual({ text: expect.stringMatching(/^😐 /) });
    expect(all.find((d) => d.id === 'lernen:anfangen')?.note).toBe('Deine Einschätzung ist gleich geblieben.');
    expect(JSON.stringify(groups)).not.toMatch(/besser|schlechter|Punkte|%/);
  });
});

// ------------------------------------------------------------------ Mit echten Wochendaten
describe('Mit echten Wochendaten (fake IndexedDB)', () => {
  let db: EigenwaertsDatabase;
  let learnPkgId: string;

  beforeEach(async () => {
    db = await freshDb();
    ({ learnPkgId } = await seed(db));
    await planWednesday(db, learnPkgId);
  });

  it('Rückblick: Zahlen der Logik, Fächer mit Farbe, Zeiten und Lernorte getrennt', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    await saveDailyReflection(db, WED, { workedMinutes: 50, location: 'hort' }, opts());
    const review = await loadWeekReview(db, KW49, opts(WED));
    if (!review) throw new Error('kein Rückblick');
    const v = reviewView(review, (name) => (name === 'Mathematik' ? '--color-sky' : undefined));
    expect(v.lines).toEqual(review.progress.lines);
    expect(v.summary).toMatchObject({ requiredDone: 1, requiredTotal: 2, optionalDone: 0 });
    expect(v.summary.subjects).toEqual([
      { id: 'Deutsch', subject: 'Deutsch', done: 0, total: 1 },
      { id: 'Mathematik', subject: 'Mathematik', subjectColorVar: '--color-sky', done: 1, total: 2 },
    ]);
    expect(v.summary.dayCounts?.map((d) => d.label)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr']);
    expect(v.summary.dayCounts?.[2]?.count).toBe(1);
    expect(v.timeLines).toEqual(review.time.lines);
    expect(v.timeNote).toBe(review.time.note);
    expect(v.reportedLocationLines).toEqual(['Im Hort gelernt: 1 Tag']);
    expect(JSON.stringify(v)).not.toContain('%');
  });

  it('Wochenbuch-Woche: Karte, Aufgaben und Tagesreflexionen abbildbar', async () => {
    await saveDailyReflection(db, WED, { satisfaction: 5, helpedOptions: ['pause'] }, opts());
    await saveWeeklyReflection(db, KW49, { freeTime: 3 }, opts());
    const week = await loadWeekbookWeek(db, KW49, opts(WED));
    if (!week) throw new Error('keine Woche');
    const card = weekCardView(week.summary, week.days);
    expect(card.note).toBe('Läuft gerade');
    expect(card.calendar.blocks.some((b) => b.kind === 'aufgabe')).toBe(true);
    expect(card.calendar.blocks.some((b) => b.kind === 'pruefung')).toBe(true);
    const tasks = assignmentTaskViews(week.assignments);
    expect(tasks.length).toBe(3);
    expect(tasks.every((t) => t.packages && t.packages.length > 0)).toBe(true);
    const [first] = week.dailyReflections;
    if (!first) throw new Error('keine Tagesreflexion');
    expect(dailyAnswerViews(first).map((a) => a.id)).toEqual(['satisfaction', 'helpedOptions']);
    expect(weeklyAnswerViews(week.weeklyReflection).map((a) => a.answer)).toEqual([null, '😐 Ein bisschen', null, null]);
  });
});

describe('Texte der Oberfläche', () => {
  it('kurz, freundlich, ohne Wertung', () => {
    for (const s of [
      shortDayText('2026-12-02'),
      dueDateText('2026-12-04'),
      examWhenText('2026-12-02', null),
      examWhenText('2026-12-02', '10:00'),
      packageWhenText(null),
      packageWhenText({ date: '2026-12-02', startTime: '14:00', endTime: '14:30' }),
      packageMinutesText(45),
    ]) {
      expectFriendly(s);
    }
    expect(shortDayText('2026-12-02')).toBe('Mi, 2. Dez');
    expect(shortDayText('kein-datum')).toBe('');
  });
});
