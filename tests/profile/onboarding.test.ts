import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { NOW, TINY_PNG, TODAY, opts } from './helpers';
import { createRepositories, openDatabase, type EigenwaertsDatabase } from '../../src/storage';
import {
  ONBOARDING_SNAPSHOT_ID,
  initialOnboardingState,
  onboardingReducer,
  type OnboardingAction,
  type OnboardingState,
} from '../../src/features/onboarding/logic';
import {
  clearDraft,
  completeOnboarding,
  isOnboardingCompleted,
  loadDraft,
  saveDraft,
  startOnboarding,
} from '../../src/features/onboarding/services';
import { importLocalWeekFile } from '../../src/features/homework/services';
import { findSubject } from '../../src/features/homework/logic';
import { greeting } from '../../src/features/profile/logic';
import { getProfile, getSettings } from '../../src/features/profile/services';
import { APP_SETTINGS_ID, USER_PROFILE_ID } from '../../src/types';

let db: EigenwaertsDatabase;

beforeEach(async () => {
  db = await freshDb();
});

function run(actions: OnboardingAction[], start: OnboardingState = initialOnboardingState()): OnboardingState {
  return actions.reduce(onboardingReducer, start);
}

const FULL_RUN: OnboardingAction[] = [
  { type: 'vorname', value: 'Testkind' },
  { type: 'alter', value: 8 },
  { type: 'klasse', value: 3 },
  { type: 'weiter' },
  { type: 'interesse-umschalten', label: 'Malen' },
  { type: 'interesse-umschalten', label: 'Playmobil' },
  { type: 'interesse-hinzufuegen', label: 'Schwimmen' },
  { type: 'weiter' },
  { type: 'fach-umschalten', key: 'mathe' },
  { type: 'fach-umschalten', key: 'deutsch' },
  { type: 'fach-umschalten', key: 'sachunterricht' },
  { type: 'fach-hinzufuegen', name: 'Schach' },
  { type: 'fach-bewerten', key: 'mathe', value: 5 },
  { type: 'fach-bewerten', key: 'deutsch', value: 3 },
  { type: 'weiter' },
  { type: 'lernfrage', dimension: 'hausaufgaben-gern', value: 3 },
  { type: 'lernfrage', dimension: 'dranbleiben', value: 1 },
  { type: 'lernfrage', dimension: 'einteilen', value: 5 },
  { type: 'weiter' },
  { type: 'lieblingsfarbe', color: '--color-apricot' },
  { type: 'avatar', avatar: 'eule' },
  { type: 'fach-farbe', key: 'mathe', color: '--color-lilac' },
  { type: 'weiter' },
];

describe('Onboarding komplett durchlaufen', () => {
  it('schreibt Profil, Fächer, einen Schnappschuss mit Datum, Lieblingsfarbe und Avatar', async () => {
    const s = run(FULL_RUN);
    expect(s.draft.readyToComplete).toBe(true);
    const result = await completeOnboarding(db, s.draft, opts());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshotCreated).toBe(true);

    const profile = await getProfile(db);
    expect(profile).toMatchObject({
      id: USER_PROFILE_ID,
      firstName: 'Testkind',
      age: 8,
      grade: 3,
      interests: ['Malen', 'Playmobil', 'Schwimmen'],
      avatar: 'eule',
      avatarImage: null,
      onboardingCompletedAt: NOW,
    });
    expect(await isOnboardingCompleted(db)).toBe(true);

    const settings = await getSettings(db);
    expect(settings.accentColor).toBe('--color-apricot');
    expect(settings.onboardingDraft).toBeNull();
    expect(settings.dayStart).toBe('07:00');

    const subjects = await db.getAll('subjects');
    expect(subjects.map((x) => x.name).sort()).toEqual(['Deutsch', 'Mathe', 'Sachunterricht', 'Schach']);
    const mathe = subjects.find((x) => x.name === 'Mathe')!;
    expect(mathe.importNames).toEqual(['Mathe', 'Mathematik']);
    expect(mathe.color).toBe('--color-lilac');
    expect(mathe.shortName).toBe('MA');
    expect(new Set(subjects.map((x) => x.color)).size).toBe(4); // automatische Farben ohne Doppelung

    const snapshots = await db.getAll('learningProfiles');
    expect(snapshots).toHaveLength(1);
    const snap = snapshots[0]!;
    expect(snap.id).toBe(ONBOARDING_SNAPSHOT_ID);
    expect(snap.date).toBe(TODAY);
    expect(snap.assessments).toEqual([
      { dimension: 'hausaufgaben-gern', value: 3 },
      { dimension: 'dranbleiben', value: 1 },
      { dimension: 'einteilen', value: 5 },
    ]);
    expect(snap.subjectAssessments).toEqual([
      { subjectId: mathe.id, value: 5 },
      { subjectId: subjects.find((x) => x.name === 'Deutsch')!.id, value: 3 },
    ]);
    // keine Klassifizierung o.ae. gespeichert
    expect(Object.keys(snap).sort()).toEqual(['assessments', 'createdAt', 'date', 'id', 'note', 'schemaVersion', 'subjectAssessments', 'updatedAt']);
    expect(snap.note).toBeNull();
  });

  it('ist idempotent: zweiter Abschluss erzeugt keine Dopplungen', async () => {
    const s = run(FULL_RUN);
    expect((await completeOnboarding(db, s.draft, opts())).ok).toBe(true);
    const first = { subjects: await db.getAll('subjects'), snaps: await db.getAll('learningProfiles'), profile: await getProfile(db) };
    const again = await completeOnboarding(db, s.draft, opts({ clock: () => '2026-12-05T08:00:00.000Z' }));
    expect(again.ok && again.snapshotCreated).toBe(false);
    expect(await db.getAll('subjects')).toEqual(first.subjects);
    expect(await db.getAll('learningProfiles')).toEqual(first.snaps);
    expect((await getProfile(db))?.onboardingCompletedAt).toBe(first.profile?.onboardingCompletedAt);
  });
});

describe('Onboarding überspringen', () => {
  it('alles überspringen: lauffähig ohne Vornamen, kein Schnappschuss, keine Fächer', async () => {
    const s = run([{ type: 'alles-ueberspringen' }]);
    const result = await completeOnboarding(db, s.draft, opts());
    expect(result.ok).toBe(true);
    const profile = await getProfile(db);
    expect(profile).toMatchObject({ firstName: '', age: null, grade: null, interests: [], avatar: null, onboardingCompletedAt: NOW });
    expect(await db.getAll('learningProfiles')).toEqual([]);
    expect(await db.getAll('subjects')).toEqual([]);
    expect((await getSettings(db)).accentColor).toBeNull();
    expect(greeting(profile?.firstName, 'woche')).toBe('Hallo! Das ist deine Woche.');
  });

  it('einzelne Lernfragen ausgelassen → Schnappschuss enthält nur beantwortete', async () => {
    const s = run([
      { type: 'ueberspringen' },
      { type: 'ueberspringen' },
      { type: 'ueberspringen' },
      { type: 'lernfrage', dimension: 'alleine-arbeiten', value: 3 },
      { type: 'ueberspringen' },
      { type: 'ueberspringen' },
    ]);
    expect(s.draft.readyToComplete).toBe(true);
    await completeOnboarding(db, s.draft, opts());
    const [snap] = await db.getAll('learningProfiles');
    expect(snap?.assessments).toEqual([{ dimension: 'alleine-arbeiten', value: 3 }]);
    expect(snap?.subjectAssessments).toEqual([]);
  });
});

describe('Abbruch und Wiederaufnahme', () => {
  it('der Zwischenstand überlebt ein Neuladen (neue Verbindung) und wird fortgesetzt', async () => {
    const start = await startOnboarding(db);
    expect(start).toMatchObject({ resumed: false, completed: false });
    const s = run(FULL_RUN.slice(0, 12), initialOnboardingState(start.draft));
    expect(s.draft.stepId).toBe('faecher');
    expect((await saveDraft(db, s.draft, opts())).ok).toBe(true);
    db.close();

    const reopened = await openDatabase();
    const resumed = await startOnboarding(reopened);
    expect(resumed.resumed).toBe(true);
    expect(resumed.draft).toEqual({ ...s.draft, updatedAt: NOW });
    expect(await loadDraft(reopened)).toEqual(resumed.draft);

    // weiter, wo es aufgehoert hat, und abschliessen
    const rest = run(FULL_RUN.slice(12), initialOnboardingState(resumed.draft));
    const result = await completeOnboarding(reopened, rest.draft, opts());
    expect(result.ok).toBe(true);
    expect(await loadDraft(reopened)).toBeNull();
    expect((await getProfile(reopened))?.firstName).toBe('Testkind');
    reopened.close();
  });

  it('Entwurf speichern legt Einstellungen mit Standards an; clearDraft lässt sonst alles stehen', async () => {
    const s = run([{ type: 'vorname', value: 'Testkind' }, { type: 'lieblingsfarbe', color: '--color-sky' }]);
    await saveDraft(db, s.draft, opts());
    const stored = await db.get('settings', APP_SETTINGS_ID);
    expect(stored).toMatchObject({ dayStart: '07:00', dayEnd: '20:00', defaultPackageMinutes: 30 });
    expect(stored?.onboardingDraft?.firstName).toBe('Testkind');
    // die Lieblingsfarbe wird erst beim Abschluss uebernommen
    expect(stored?.accentColor).toBeNull();
    await clearDraft(db, opts());
    expect(await loadDraft(db)).toBeNull();
    expect((await db.get('settings', APP_SETTINGS_ID))?.dayEnd).toBe('20:00');
  });

  it('Profilbild im Entwurf wird übernommen', async () => {
    const s = run([{ type: 'profilbild', dataUrl: TINY_PNG }, { type: 'alles-ueberspringen' }]);
    await saveDraft(db, s.draft, opts());
    const resumed = await startOnboarding(db);
    expect(resumed.draft.avatarImage).toBe(TINY_PNG);
    await completeOnboarding(db, resumed.draft, opts());
    expect((await getProfile(db))?.avatarImage).toBe(TINY_PNG);
  });
});

describe('Fach-Zuordnung „Mathe“ ↔ „Mathematik“ (Plan KW49)', () => {
  it('Onboarding zuerst, dann Import: Aufgaben passen zu Mathe, kein Doppel-Fach', async () => {
    const o = opts(); // eine ID-Folge fuer alle Dienste
    const s = run([
      { type: 'ueberspringen' },
      { type: 'ueberspringen' },
      { type: 'fach-umschalten', key: 'mathe' },
      { type: 'fach-umschalten', key: 'deutsch' },
      { type: 'alles-ueberspringen' },
    ]);
    await completeOnboarding(db, s.draft, o);
    const imported = await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), o);
    expect(imported.ok).toBe(true);

    const subjects = await db.getAll('subjects');
    expect(subjects.map((x) => x.name).sort()).toEqual(['Deutsch', 'Mathe']);
    const assignments = await createRepositories(db).assignments.listByWeek('2026-KW49');
    const mathTasks = assignments.filter((a) => a.subject === 'Mathematik');
    expect(mathTasks.length).toBeGreaterThan(0);
    for (const a of mathTasks) expect(findSubject(subjects, a.subject)?.name).toBe('Mathe');
  });

  it('Import zuerst, dann Onboarding: vorhandenes „Mathematik“ wird vorausgewählt und erweitert, nicht verdoppelt', async () => {
    const o = opts(); // eine ID-Folge fuer alle Dienste
    await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), o);
    const before = await db.getAll('subjects');
    const imported = before.find((x) => x.name === 'Mathematik')!;
    expect(imported).toBeDefined();

    const start = await startOnboarding(db);
    expect(start.draft.subjects.map((c) => c.key).sort()).toEqual(['deutsch', 'mathe']);
    // auch erneutes Antippen/Eintippen erzeugt keine Dopplung
    const s = run(
      [
        { type: 'ueberspringen' },
        { type: 'ueberspringen' },
        { type: 'fach-hinzufuegen', name: 'Mathe' },
        { type: 'fach-bewerten', key: 'mathe', value: 1 },
        { type: 'alles-ueberspringen' },
      ],
      initialOnboardingState(start.draft),
    );
    await completeOnboarding(db, s.draft, o);

    const after = await db.getAll('subjects');
    expect(after).toHaveLength(before.length);
    const mathe = after.find((x) => x.id === imported.id)!;
    expect(mathe.name).toBe('Mathematik'); // Name bleibt, nichts wird umbenannt
    expect(mathe.color).toBe(imported.color); // Farbe bleibt, weil keine neue gewaehlt
    expect(mathe.importNames).toEqual(['Mathematik', 'Mathe']);
    const [snap] = await db.getAll('learningProfiles');
    expect(snap?.subjectAssessments).toEqual([{ subjectId: imported.id, value: 1 }]);

    // erneuter Import aendert daran nichts
    expect((await importLocalWeekFile(db, JSON.stringify(plans.kw49r2()), o)).ok).toBe(true);
    const final = await db.getAll('subjects');
    expect(final.filter((x) => /^mathe/i.test(x.name))).toHaveLength(1);
    expect(final.filter((x) => x.name === 'Deutsch')).toHaveLength(1);
  });
});
