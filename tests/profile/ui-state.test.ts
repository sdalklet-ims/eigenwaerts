// Zustandslogik der Phase-4-Oberflaeche (ohne React): Kennenlernreise-Sitzung, Profil-Store,
// Akzentfarbe, Loeschen aller Daten, Kalender-Einstellungen. Nur Fantasiedaten.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { NOW, TODAY, opts } from './helpers';
import { STORE_NAMES, exportAll, type EigenwaertsDatabase } from '../../src/storage';
import { OnboardingSession } from '../../src/features/onboarding/state/session';
import { ProfileStore } from '../../src/features/profile/state/profileStore';
import { INK_HEX, PASTEL_HEX, applyAccentColor, contrastRatio } from '../../src/features/profile/state/accent';
import { ACCENT_COLORS } from '../../src/features/profile/logic';
import { PASTEL_COLOR_OPTIONS } from '../../src/features/onboarding/components';
import { addSnapshot, deleteAllData, getProfile, getSettings, updateSettings } from '../../src/features/profile/services';
import { backupFileName } from '../../src/features/profile/ui/backupFile';
import { formatLongDate, formatLongDateTime } from '../../src/features/profile/ui/format';
import { CalendarController } from '../../src/features/calendar/state/controller';
import { DEFAULT_LEARN_MINUTES, learnMinutesFromSettings } from '../../src/features/calendar/state/persistence';
import { APP_SETTINGS_ID } from '../../src/types';

let db: EigenwaertsDatabase;

beforeEach(async () => {
  db = await freshDb();
});

const session = () => new OnboardingSession(db, opts());

describe('Kennenlernreise-Sitzung', () => {
  it('erster Start: Begrüßung, noch kein Entwurf gespeichert', async () => {
    const s = session();
    await s.start();
    expect(s.getState()).toMatchObject({ status: 'ready', showWelcome: true, resumed: false, saveState: 'idle' });
    expect((await db.get('settings', APP_SETTINGS_ID))?.onboardingDraft ?? null).toBeNull();
  });

  it('speichert laufend und fasst schnelles Tippen zusammen (letzter Stand gewinnt)', async () => {
    const s = session();
    await s.start();
    s.begin();
    for (const v of ['L', 'Lu', 'Lum', 'Lumi']) s.dispatch({ type: 'vorname', value: v });
    s.dispatch({ type: 'weiter' });
    await s.flush();
    expect(s.getState().saveState).toBe('saved');
    const stored = (await db.get('settings', APP_SETTINGS_ID))?.onboardingDraft;
    expect(stored).toMatchObject({ firstName: 'Lumi', stepId: 'interessen' });
  });

  it('Neuladen setzt am selben Schritt fort (ohne Begrüßung)', async () => {
    const a = session();
    await a.start();
    a.begin();
    a.dispatch({ type: 'vorname', value: 'Pim' });
    a.dispatch({ type: 'weiter' });
    a.dispatch({ type: 'interesse-umschalten', label: 'Lesen' });
    await a.flush();

    const b = session();
    await b.start();
    expect(b.getState()).toMatchObject({ showWelcome: false, resumed: true });
    expect(b.draft).toMatchObject({ stepId: 'interessen', firstName: 'Pim', interests: ['Lesen'] });
  });

  it('ungültige Eingabe ändert nichts und speichert nicht', async () => {
    const s = session();
    await s.start();
    s.dispatch({ type: 'alter', value: 99 });
    expect(s.getState().onb.notice).toMatch(/Alter/);
    expect(s.getState().saveState).toBe('idle');
    expect(s.draft.age).toBeNull();
  });

  it('„Alles überspringen“ ohne Namen und Abschluss: App läuft, Entwurf ist weg', async () => {
    const s = session();
    await s.start();
    s.skipAll();
    expect(s.draft.readyToComplete).toBe(true);
    expect(await s.complete()).toBe(true);
    expect(s.getState().status).toBe('done');
    const profile = await getProfile(db);
    expect(profile?.firstName).toBe('');
    expect(profile?.onboardingCompletedAt).toBe(NOW);
    expect((await getSettings(db)).onboardingDraft).toBeNull();
    // nach dem Abschluss wird nichts mehr in den Entwurf geschrieben
    s.dispatch({ type: 'vorname', value: 'Spät' });
    await s.flush();
    expect((await getSettings(db)).onboardingDraft).toBeNull();
    expect((await getProfile(db))?.firstName).toBe('');
  });

  it('Abschluss mit Antworten: Lieblingsfarbe, Fächer, ein Schnappschuss', async () => {
    const s = session();
    await s.start();
    s.begin();
    s.dispatch({ type: 'vorname', value: 'Lumi' });
    s.dispatch({ type: 'fach-umschalten', key: 'mathe' });
    s.dispatch({ type: 'fach-bewerten', key: 'mathe', value: 5 });
    s.dispatch({ type: 'lernfrage', dimension: 'dranbleiben', value: 3 });
    s.dispatch({ type: 'lieblingsfarbe', color: '--color-lilac' });
    s.dispatch({ type: 'alles-ueberspringen' });
    expect(await s.complete()).toBe(true);
    expect((await getSettings(db)).accentColor).toBe('--color-lilac');
    expect((await db.getAll('subjects')).map((x) => x.name)).toEqual(['Mathe']);
    const snaps = await db.getAll('learningProfiles');
    expect(snaps).toHaveLength(1);
    expect(snaps[0]?.date).toBe(TODAY);
  });
});

describe('Profil-Store', () => {
  it('lädt Standards ohne Profil; Abschluss wird nach reload sichtbar', async () => {
    const store = new ProfileStore(db, opts());
    await store.init();
    expect(store.getState()).toMatchObject({ status: 'ready', profile: null, onboardingCompleted: false });
    expect(store.getState().settings.defaultPackageMinutes).toBe(30);
    const s = session();
    await s.start();
    s.skipAll();
    await s.complete();
    await store.reload();
    expect(store.getState().onboardingCompleted).toBe(true);
  });

  it('ungültige Einstellungen: freundliche Meldung, Zustand bleibt; gültige werden verteilt', async () => {
    const store = new ProfileStore(db, opts());
    await store.init();
    let calls = 0;
    store.subscribe(() => calls++);
    const bad = await store.updateSettings({ dayStart: '08:00', dayEnd: '10:00' });
    expect(bad).toMatchObject({ ok: false, field: 'dayEnd' });
    expect(store.getState().settings.dayEnd).toBe('20:00');
    expect(calls).toBe(0);
    const good = await store.updateSettings({ accentColor: 'buttergelb' });
    expect(good.ok).toBe(true);
    expect(store.getState().settings.accentColor).toBe('--color-butter');
    expect(calls).toBe(1);
  });

  it('Profil ändern und Sicherung merken', async () => {
    const store = new ProfileStore(db, opts());
    await store.init();
    const r = await store.updateProfile({ firstName: '  Lumi  ', age: 8 });
    expect(r.ok).toBe(true);
    expect(store.getState().profile).toMatchObject({ firstName: 'Lumi', age: 8 });
    expect((await store.updateProfile({ age: 40 })).ok).toBe(false);
    expect(store.getState().profile?.age).toBe(8);
    await store.markBackupDone();
    expect(store.getState().settings.lastBackupAt).toBe(NOW);
  });
});

describe('Akzentfarbe', () => {
  it('setzt --accent am Element, Unbekanntes → Salbeigrün', () => {
    const el = document.createElement('div');
    applyAccentColor('--color-lilac', el);
    expect(el.style.getPropertyValue('--accent')).toBe('var(--color-lilac)');
    applyAccentColor('neon', el);
    expect(el.style.getPropertyValue('--accent')).toBe('var(--color-sage)');
    applyAccentColor(null, el);
    expect(el.getAttribute('data-accent')).toBe('sage');
  });

  it('Tusche-Text bleibt auf allen Lieblingsfarben gut lesbar (Kontrast ≥ 7:1)', () => {
    const tokens = ACCENT_COLORS.map((c) => c.cssVar).sort();
    expect(Object.keys(PASTEL_HEX).sort()).toEqual(tokens);
    expect(PASTEL_COLOR_OPTIONS.map((o) => o.token).sort()).toEqual(tokens);
    for (const hex of Object.values(PASTEL_HEX)) expect(contrastRatio(INK_HEX, hex)).toBeGreaterThanOrEqual(7);
  });
});

describe('Alle Daten löschen', () => {
  it('leert alle Speicher in einem Schritt', async () => {
    await updateSettings(db, { accentColor: '--color-sky' }, opts());
    await addSnapshot(db, TODAY, [{ dimension: 'pausen', value: 3 }], [], opts());
    expect((await deleteAllData(db)).ok).toBe(true);
    for (const name of STORE_NAMES) expect(await db.count(name)).toBe(0);
    const empty = await exportAll(db, NOW);
    expect(Object.values(empty.stores).every((r) => r?.length === 0)).toBe(true);
  });
});

describe('Kalender liest die Einstellungen neu', () => {
  it('Tageszeiten und Lernzeit-Länge wirken nach reloadSettings', async () => {
    const c = new CalendarController(db, { clock: () => NOW, makeId: opts().makeId, today: () => TODAY });
    await c.init();
    expect(c.getState().learnMinutes).toBe(DEFAULT_LEARN_MINUTES);
    expect((await updateSettings(db, { dayStart: '08:00', dayEnd: '18:00', defaultPackageMinutes: 45 }, opts())).ok).toBe(true);
    await c.reloadSettings();
    expect(c.getState().bounds).toEqual({ startMinutes: 480, endMinutes: 1080 });
    expect(c.getState().learnMinutes).toBe(45);
  });

  it('ungültige Lernzeit-Länge → 30 Minuten', () => {
    expect(learnMinutesFromSettings(undefined)).toBe(30);
    expect(learnMinutesFromSettings({ defaultPackageMinutes: 20 })).toBe(30);
    expect(learnMinutesFromSettings({ defaultPackageMinutes: 60 })).toBe(60);
  });
});

describe('Texte und Dateinamen', () => {
  it('Sicherungsdatei und Datum', () => {
    expect(backupFileName('2026-12-02')).toBe('eigenwaerts-sicherung-2026-12-02.json');
    expect(formatLongDate('2026-12-02')).toBe('2. Dezember 2026');
    expect(formatLongDate('kaputt')).toBe('kaputt');
    expect(formatLongDateTime('2026-03-01T10:00:00.000Z')).toBe('1. März 2026');
  });
});

describe('Profilbild-Datei (Vorprüfung, das Verkleinern selbst prüft der Browser-Test)', () => {
  it('lehnt Nicht-Bilder und riesige Dateien freundlich ab, ohne zu werfen', async () => {
    const { fileToAvatarDataUrl, PHOTO_MESSAGES, MAX_SOURCE_BYTES } = await import('../../src/features/profile/ui/photo');
    expect(await fileToAvatarDataUrl(new Blob(['hallo'], { type: 'text/plain' }))).toEqual({ ok: false, message: PHOTO_MESSAGES.type });
    const huge = { type: 'image/jpeg', size: MAX_SOURCE_BYTES + 1 } as Blob;
    expect(await fileToAvatarDataUrl(huge)).toEqual({ ok: false, message: PHOTO_MESSAGES.size });
  });
});
