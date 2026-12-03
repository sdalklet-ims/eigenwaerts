// Phase 8: inhaltliche Pruefung der Zusatzfelder beim Zurueckholen einer Sicherung und
// Abnahmefall 19 (vollstaendiger Export → Loeschen → Import ergibt identische Daten ueber
// ALLE Datenbereiche, inkl. der Phase-5/6/7-Felder). Alles Fantasiedaten.

import { beforeEach, describe, expect, it } from 'vitest';
import { LATER, NOW, freshDb, makeExamPackage, makePackage, plans } from '../helpers';
import {
  BACKUP_ENUMS,
  BACKUP_TEXT_MAX,
  BACKUP_WORKED_MINUTES_MAX,
  STORE_NAMES,
  backupToJson,
  createRepositories,
  exportAll,
  importAll,
  importAllFromJson,
  importWeekPlan,
  validateBackup,
  type BackupFile,
  type EigenwaertsDatabase,
} from '../../src/storage';
import {
  APP_SETTINGS_ID,
  SCHEMA_VERSIONS,
  USER_PROFILE_ID,
  type AppSettings,
  type DailyReflection,
  type ExamReflection,
  type PersonalInsight,
  type WeeklyReflection,
} from '../../src/types';
import {
  DAILY_HELPED_IDS,
  DIFFICULTY_IDS,
  HELP_NEEDED_IDS,
  LOCATION_IDS,
  MAX_WORKED_MINUTES,
  OTHER_TEXT_MAX,
  PLAN_WORKED_IDS,
  TOMORROW_IDS,
} from '../../src/features/daily/logic';
import { NEXT_WEEK_OPTION_IDS, NEXT_WEEK_OWN_MAX } from '../../src/features/weekbook/logic/weeklyReflection';
import { INSIGHT_TEXT_MAX } from '../../src/features/weekbook/logic/insights';
import { INSIGHT_RULE_TEXTS } from '../../src/features/weekbook/logic/texts';
import { EXAM_REFLECTION_QUESTIONS, OTHER_TEXT_MAX as EXAM_OTHER_TEXT_MAX } from '../../src/features/exams/logic/reflection';
import { deleteAllData } from '../../src/features/profile/services/reset';

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

const base = (id: string) => ({ id, createdAt: NOW, updatedAt: NOW });

const FULL_DAILY: DailyReflection = {
  ...base('tag:2026-12-01'),
  schemaVersion: SCHEMA_VERSIONS.dailyReflection,
  date: '2026-12-01',
  mood: null,
  wentWell: null,
  wasHard: null,
  helpedMe: null,
  packageIds: ['paket:1'],
  satisfaction: 5,
  difficulty: 'mittel',
  planWorked: 'teilweise',
  helpNeeded: 'etwas',
  helpedOptions: ['pause', 'etwas-anderes'],
  helpedOtherText: 'Mit dem Hund rausgehen',
  location: 'hort',
  workedMinutes: 45,
  packageMinutes: [{ ref: { type: 'assignmentPackage', id: 'paket:1' }, minutes: 30 }],
  tomorrowDifferent: 'etwas-anderes',
  tomorrowOtherText: 'Erst Mathe, dann Lesen',
};

const FULL_WEEKLY: WeeklyReflection = {
  ...base('wochenreflexion:2026-KW48'),
  schemaVersion: SCHEMA_VERSIONS.weeklyReflection,
  weekId: '2026-KW48',
  mood: null,
  proudOf: null,
  wasHard: null,
  nextWeekIdea: null,
  satisfaction: 3,
  freeTime: 5,
  splitting: 1,
  nextWeekOptions: ['kleinere-pakete', 'mehr-im-hort'],
  nextWeekOwn: 'Lesen am Morgen',
  showInPlanning: false,
};

const FULL_EXAM_REFLECTION: ExamReflection = {
  ...base('pruefungsreflexion:EX-2026-12-11-MA'),
  schemaVersion: SCHEMA_VERSIONS.examReflection,
  examId: 'EX-2026-12-11-MA',
  date: '2026-12-11',
  feltPrepared: 3,
  whatHelped: null,
  nextTime: null,
  practicedCameUp: 'teilweise',
  planHelped: 'ja',
  feltDuring: 5,
  helpedOptions: ['lernplan', 'anderes'],
  helpedOtherText: 'Karteikarten',
  nextTimeChoice: 'oefter-kurz',
};

const INSIGHT: PersonalInsight = {
  ...base('entdeckung:1'),
  schemaVersion: SCHEMA_VERSIONS.personalInsight,
  text: INSIGHT_RULE_TEXTS['pausen-geholfen'],
  ruleId: 'pausen-geholfen',
  sources: [
    { type: 'dailyReflection', id: 'tag:2026-12-01' },
    { type: 'weeklyReflection', id: 'wochenreflexion:2026-KW48' },
  ],
  status: 'bestaetigt',
  decidedAt: LATER,
};

const OWN_INSIGHT: PersonalInsight = {
  ...base('entdeckung:2'),
  schemaVersion: SCHEMA_VERSIONS.personalInsight,
  text: 'Ich arbeite gern am Fenster.',
  ruleId: null,
  sources: [{ type: 'selbst' }],
  status: 'geaendert',
  decidedAt: LATER,
};

const FULL_SETTINGS: AppSettings = {
  ...base(APP_SETTINGS_ID),
  schemaVersion: SCHEMA_VERSIONS.appSettings,
  dataBaseUrl: 'data/',
  dayStart: '07:00',
  dayEnd: '19:00',
  defaultPackageMinutes: 15,
  reducedMotion: false,
  lastIndexCheckAt: NOW,
  lastBackupAt: null,
  accentColor: '--color-sky',
  onboardingDraft: null,
  dailyReflectionDismissedOn: '2026-12-01',
  insightRuleMemos: [
    { ruleId: 'pausen-geholfen', lastSuggestedAt: NOW, closedAt: null },
    { ruleId: 'ruhe-geholfen', lastSuggestedAt: NOW, closedAt: LATER },
  ],
  learningCheckInPostponedOn: '2026-11-20',
};

/** Fuellt JEDEN Datenbereich mit mindestens einem Datensatz (Fantasiedaten). */
async function fillAllStores(target: EigenwaertsDatabase) {
  const repos = createRepositories(target);
  await importWeekPlan(target, plans.kw49r1(), NOW);
  await importWeekPlan(target, plans.kw49r2(), LATER); // Schnappschuesse, Aufgaben, Arbeiten, Konflikte
  await repos.assignmentPackages.put({
    ...makePackage('paket:1', '2026-KW49:2026-KW49-MA-01', '2026-KW49', [24, 25], 'geschafft', 'termin:1'),
    estimatedAt: NOW,
  });
  await repos.examLearningPackages.put({ ...makeExamPackage('lern:1', 'EX-2026-12-11-MA'), estimatedAt: NOW });
  await repos.profile.put({
    ...base(USER_PROFILE_ID),
    schemaVersion: SCHEMA_VERSIONS.userProfile,
    firstName: 'Testkind',
    grade: 3,
    avatar: 'fuchs',
    interests: ['Malen', 'Fußball'],
    onboardingCompletedAt: NOW,
    age: 8,
    avatarImage: null,
  });
  await repos.settings.put(FULL_SETTINGS);
  await repos.learningProfiles.put({
    ...base('lernprofil:2026-11-01'),
    schemaVersion: SCHEMA_VERSIONS.learningProfileSnapshot,
    date: '2026-11-01',
    assessments: [{ dimension: 'dranbleiben', value: 3 }],
    subjectAssessments: [{ subjectId: 'fach:mathe', value: 5 }],
    note: null,
  });
  await repos.subjects.put({
    ...base('fach:mathe'),
    schemaVersion: SCHEMA_VERSIONS.subject,
    name: 'Mathe',
    shortName: 'Ma',
    color: '--color-sky',
    icon: null,
    importNames: ['Mathematik'],
    archived: false,
  });
  await repos.recurringEvents.put({
    ...base('serie:hort'),
    schemaVersion: SCHEMA_VERSIONS.recurringEvent,
    title: 'Hort',
    kind: 'hort',
    collisionClass: 'rahmen',
    weekdays: [1, 2, 3, 4],
    startTime: '13:00',
    endTime: '16:00',
    validFrom: '2026-09-01',
    validUntil: null,
    exceptionDates: ['2026-12-03'],
    active: true,
  });
  await repos.calendarEvents.put({
    ...base('termin:1'),
    schemaVersion: SCHEMA_VERSIONS.calendarEvent,
    title: 'Mathe Seiten 24–25',
    kind: 'aufgabe',
    collisionClass: 'aufgabe',
    date: '2026-12-01',
    startTime: '13:15',
    endTime: '13:45',
    recurringEventId: null,
    packageRef: { type: 'assignmentPackage', id: 'paket:1' },
    hortContainerId: 'hort:2026-12-01',
    notes: null,
  });
  await repos.hortContainers.put({
    ...base('hort:2026-12-01'),
    schemaVersion: SCHEMA_VERSIONS.hortContainer,
    title: 'Hort',
    date: '2026-12-01',
    startTime: '13:00',
    endTime: '15:30',
    recurringEventId: 'serie:hort',
    notes: null,
  });
  await repos.dailyReflections.put(FULL_DAILY);
  await repos.examReflections.put(FULL_EXAM_REFLECTION);
  await repos.weeklyReflections.put(FULL_WEEKLY);
  await repos.insights.put(INSIGHT);
  await repos.insights.put(OWN_INSIGHT);
}

function withRecord(backup: BackupFile, store: keyof BackupFile['stores'], patch: Record<string, unknown>, index = 0): unknown {
  const copy = JSON.parse(JSON.stringify(backup)) as BackupFile;
  const list = copy.stores[store]!;
  list[index] = { ...list[index], ...patch };
  return copy;
}

describe('Wertelisten der Sicherungspruefung passen zur Fach-Logik', () => {
  it('Tagesreflexion, Wochenreflexion, Pruefungsreflexion, Laengen', () => {
    expect(BACKUP_ENUMS.dailyDifficulty).toEqual(DIFFICULTY_IDS);
    expect(BACKUP_ENUMS.dailyPlanWorked).toEqual(PLAN_WORKED_IDS);
    expect(BACKUP_ENUMS.dailyHelpNeeded).toEqual(HELP_NEEDED_IDS);
    expect(BACKUP_ENUMS.dailyHelped).toEqual(DAILY_HELPED_IDS);
    expect(BACKUP_ENUMS.dailyLocation).toEqual(LOCATION_IDS);
    expect(BACKUP_ENUMS.dailyTomorrow).toEqual(TOMORROW_IDS);
    expect(BACKUP_ENUMS.weeklyNextWeek).toEqual(NEXT_WEEK_OPTION_IDS);
    expect(BACKUP_ENUMS.threeStep).toEqual(EXAM_REFLECTION_QUESTIONS.practicedCameUp.options.map((o) => o.id));
    expect(BACKUP_ENUMS.examHelped).toEqual(EXAM_REFLECTION_QUESTIONS.helpedOptions.options.map((o) => o.id));
    expect(BACKUP_ENUMS.examNextTime).toEqual(EXAM_REFLECTION_QUESTIONS.nextTimeChoice.options.map((o) => o.id));
    expect(BACKUP_WORKED_MINUTES_MAX).toBe(MAX_WORKED_MINUTES);
    for (const max of [OTHER_TEXT_MAX, NEXT_WEEK_OWN_MAX, INSIGHT_TEXT_MAX, EXAM_OTHER_TEXT_MAX]) expect(BACKUP_TEXT_MAX).toBe(max);
    for (const text of Object.values(INSIGHT_RULE_TEXTS)) expect(text.length).toBeLessThanOrEqual(BACKUP_TEXT_MAX);
  });
});

describe('(19) vollständiger Export → Löschen → Import', () => {
  it('ergibt identische Daten über ALLE Datenbereiche, inkl. Phase-5/6/7-Felder', async () => {
    await fillAllStores(db);
    const before = await exportAll(db, LATER);
    // Jeder Datenbereich ist wirklich gefuellt (sonst waere der Vergleich schwach).
    for (const name of STORE_NAMES) expect(before.stores[name]?.length, name).toBeGreaterThan(0);
    const json = backupToJson(before);

    expect(await deleteAllData(db)).toEqual({ ok: true });
    const empty = await exportAll(db, LATER);
    for (const name of STORE_NAMES) expect(empty.stores[name], name).toEqual([]);

    const result = await importAllFromJson(db, json);
    expect(result.ok).toBe(true);
    const after = await exportAll(db, LATER);
    expect(after).toEqual(before);
    // Stichproben der neuen Felder (wortgleich zurueck)
    const repos = createRepositories(db);
    expect(await repos.dailyReflections.get(FULL_DAILY.id)).toEqual(FULL_DAILY);
    expect(await repos.weeklyReflections.get(FULL_WEEKLY.id)).toEqual(FULL_WEEKLY);
    expect(await repos.examReflections.get(FULL_EXAM_REFLECTION.id)).toEqual(FULL_EXAM_REFLECTION);
    expect(await repos.insights.get(OWN_INSIGHT.id)).toEqual(OWN_INSIGHT);
    expect(await repos.settings.get()).toEqual(FULL_SETTINGS);
  });
});

describe('Zusatzfelder: gültige, ältere und unbekannte Angaben', () => {
  it('ältere Datensätze ohne die neuen Felder bleiben gültig', async () => {
    await fillAllStores(db);
    const backup = await exportAll(db, LATER);
    const strip = (r: Record<string, unknown>, keys: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k)));
    const old = JSON.parse(JSON.stringify(backup)) as BackupFile;
    old.stores.dailyReflections = old.stores.dailyReflections!.map((r) =>
      strip(r, ['satisfaction', 'difficulty', 'planWorked', 'helpNeeded', 'helpedOptions', 'helpedOtherText', 'location', 'workedMinutes', 'packageMinutes', 'tomorrowDifferent', 'tomorrowOtherText']),
    );
    old.stores.weeklyReflections = old.stores.weeklyReflections!.map((r) =>
      strip(r, ['satisfaction', 'freeTime', 'splitting', 'nextWeekOptions', 'nextWeekOwn', 'showInPlanning']),
    );
    old.stores.settings = old.stores.settings!.map((r) =>
      strip(r, ['accentColor', 'onboardingDraft', 'dailyReflectionDismissedOn', 'insightRuleMemos', 'learningCheckInPostponedOn']),
    );
    old.stores.examReflections = old.stores.examReflections!.map((r) =>
      strip(r, ['practicedCameUp', 'planHelped', 'feltDuring', 'helpedOptions', 'helpedOtherText', 'nextTimeChoice']),
    );
    expect(validateBackup(old).ok).toBe(true);
    expect((await importAll(db, old)).ok).toBe(true);
  });

  it('null bei allen optionalen Feldern ist gültig; unbekannte Zusatzfelder stören nicht', () => {
    const backup = {
      format: 'eigenwaerts-backup',
      schemaVersion: 1,
      exportedAt: LATER,
      dbVersion: 1,
      stores: {
        dailyReflections: [
          {
            ...FULL_DAILY,
            satisfaction: null,
            difficulty: null,
            planWorked: null,
            helpNeeded: null,
            helpedOptions: [],
            helpedOtherText: null,
            location: null,
            workedMinutes: null,
            packageMinutes: [],
            tomorrowDifferent: null,
            tomorrowOtherText: null,
            spaeteresFeld: 'ok',
          },
        ],
        weeklyReflections: [{ ...FULL_WEEKLY, satisfaction: null, nextWeekOptions: [], nextWeekOwn: null, showInPlanning: null }],
        insights: [{ ...INSIGHT, decidedAt: null, status: 'vorgeschlagen' }],
        settings: [{ ...FULL_SETTINGS, insightRuleMemos: [], dailyReflectionDismissedOn: null, learningCheckInPostponedOn: null }],
      },
    };
    const result = validateBackup(backup);
    expect(result.ok, JSON.stringify(result)).toBe(true);
  });
});

describe('Zusatzfelder: kaputte Angaben werden freundlich abgelehnt, ohne Teil-Import', () => {
  it('Typen, erlaubte Werte und Längen', async () => {
    await fillAllStores(db);
    const before = await exportAll(db, LATER);
    const long = 'x'.repeat(BACKUP_TEXT_MAX + 1);

    const cases: Array<[unknown, RegExp]> = [
      // Tagesreflexion
      [withRecord(before, 'dailyReflections', { satisfaction: 7 }), /dailyReflections, Eintrag 1: „Zufriedenheit“ hat einen Wert, den diese App nicht kennt/],
      [withRecord(before, 'dailyReflections', { difficulty: 'sehr schwer' }), /„Schwierigkeit“/],
      [withRecord(before, 'dailyReflections', { helpedOptions: ['pause', 'zaubern'] }), /„Was geholfen hat“/],
      [withRecord(before, 'dailyReflections', { helpedOptions: 'pause' }), /„Was geholfen hat“/],
      [withRecord(before, 'dailyReflections', { helpedOtherText: long }), /„Eigener Text“ ist zu lang \(höchstens 200 Zeichen\)/],
      [withRecord(before, 'dailyReflections', { workedMinutes: -5 }), /„Arbeitszeit“/],
      [withRecord(before, 'dailyReflections', { workedMinutes: 12.5 }), /„Arbeitszeit“/],
      [withRecord(before, 'dailyReflections', { workedMinutes: '45' }), /„Arbeitszeit“/],
      [withRecord(before, 'dailyReflections', { packageMinutes: [{ ref: { type: 'foto', id: 'x' }, minutes: 5 }] }), /„Minuten je Paket“/],
      [withRecord(before, 'dailyReflections', { location: 'schule' }), /„Lernort“/],
      // Wochenreflexion
      [withRecord(before, 'weeklyReflections', { freeTime: 0 }), /weeklyReflections, Eintrag 1: „Freie Zeit“/],
      [withRecord(before, 'weeklyReflections', { nextWeekOptions: ['genauso', 'genauso'] }), /„Nächste Woche“/],
      [withRecord(before, 'weeklyReflections', { nextWeekOwn: long }), /„Eigene Idee“ ist zu lang/],
      [withRecord(before, 'weeklyReflections', { showInPlanning: 'ja' }), /„Bei der Planung zeigen“/],
      // Pruefungsreflexion
      [withRecord(before, 'examReflections', { practicedCameUp: 'vielleicht' }), /examReflections, Eintrag 1/],
      // Entdeckungen
      [withRecord(before, 'insights', { status: 'super' }), /insights, Eintrag 1: „Stand“/],
      [withRecord(before, 'insights', { text: long }), /„Text“ ist zu lang/],
      [withRecord(before, 'insights', { text: '' }), /insights, Eintrag 1/],
      [withRecord(before, 'insights', { sources: [{ type: 'internet' }] }), /„Quellen“/],
      // Einstellungen
      [withRecord(before, 'settings', { insightRuleMemos: [{ ruleId: 'pausen-geholfen', lastSuggestedAt: 'gestern' }] }), /settings, Eintrag 1: „Merkzettel“/],
      [withRecord(before, 'settings', { dailyReflectionDismissedOn: '1.12.2026' }), /settings, Eintrag 1/],
      [withRecord(before, 'settings', { reducedMotion: 'ja' }), /settings, Eintrag 1/],
    ];
    for (const [input, pattern] of cases) {
      const result = await importAll(db, input);
      expect(result.ok, String(pattern)).toBe(false);
      if (!result.ok) {
        const text = result.errors.map((e) => e.message).join('\n');
        expect(text, String(pattern)).toMatch(pattern);
        // Kindgerecht/sachlich: keine technischen ajv-Texte wie „must be“ oder „anyOf“
        expect(text).not.toMatch(/must|anyOf|should/);
      }
    }
    // Nichts wurde teilweise uebernommen
    expect(await exportAll(db, LATER)).toEqual(before);
  });

  it('ein kaputtes Feld verhindert den ganzen Import, auch wenn alles andere stimmt', async () => {
    await fillAllStores(db);
    const before = await exportAll(db, LATER);
    const changed = JSON.parse(JSON.stringify(before)) as BackupFile;
    changed.stores.subjects = [{ ...changed.stores.subjects![0], name: 'Musik' }];
    changed.stores.weeklyReflections = [{ ...changed.stores.weeklyReflections![0], splitting: 9 }];
    const result = await importAll(db, changed);
    expect(result.ok).toBe(false);
    expect((await createRepositories(db).subjects.get('fach:mathe'))?.name).toBe('Mathe');
  });
});
