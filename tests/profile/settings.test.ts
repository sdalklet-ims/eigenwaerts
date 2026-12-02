import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import { NOW, opts } from './helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import { SETTINGS_MESSAGES, accentColorVar, applySettingsPatch, defaultSettings } from '../../src/features/profile/logic';
import { getSettings, markBackupDone, updateSettings } from '../../src/features/profile/services';
import { boundsFromSettings, loadDayBounds } from '../../src/features/calendar/state/persistence';
import { APP_SETTINGS_ID, SCHEMA_VERSIONS, type AppSettings } from '../../src/types';

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

describe('Einstellungs-Validierung (rein)', () => {
  const base = defaultSettings(NOW);

  it('Standards passen zum Kalender', () => {
    expect(base).toMatchObject({ dayStart: '07:00', dayEnd: '20:00', defaultPackageMinutes: 15, accentColor: null });
    expect(boundsFromSettings(base)).toEqual({ startMinutes: 420, endMinutes: 1200 });
    expect(accentColorVar(base)).toBe('--color-sage');
  });

  it('nimmt gültige Werte an', () => {
    const r = applySettingsPatch(base, { dayStart: '06:45', dayEnd: '21:30', defaultPackageMinutes: 45, accentColor: 'kirschblüte', reducedMotion: true }, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.settings).toMatchObject({ dayStart: '06:45', dayEnd: '21:30', defaultPackageMinutes: 45, accentColor: '--color-blossom', reducedMotion: true });
      expect(accentColorVar(r.settings)).toBe('--color-blossom');
    }
    expect(applySettingsPatch(base, { dayStart: '08:00', dayEnd: '12:00' }, NOW).ok).toBe(true); // genau 4 Stunden
    expect(applySettingsPatch(base, { dayEnd: '24:00' }, NOW).ok).toBe(true);
    const reset = applySettingsPatch({ ...base, accentColor: '--color-sky' }, { accentColor: null }, NOW);
    expect(reset.ok && reset.settings.accentColor).toBeNull();
  });

  it('lehnt ungültige Werte freundlich ab (ohne Exception)', () => {
    const cases: Array<[unknown, string, string]> = [
      [{ dayStart: '7 Uhr' }, 'dayStart', SETTINGS_MESSAGES.time],
      [{ dayStart: '25:00' }, 'dayStart', SETTINGS_MESSAGES.time],
      [{ dayStart: '07:10' }, 'dayStart', SETTINGS_MESSAGES.grid],
      [{ dayEnd: 1900 }, 'dayEnd', SETTINGS_MESSAGES.time],
      [{ dayStart: '20:00', dayEnd: '08:00' }, 'dayEnd', SETTINGS_MESSAGES.order],
      [{ dayStart: '10:00', dayEnd: '10:00' }, 'dayEnd', SETTINGS_MESSAGES.order],
      [{ dayStart: '09:00', dayEnd: '12:45' }, 'dayEnd', SETTINGS_MESSAGES.span],
      [{ dayStart: '17:00' }, 'dayStart', SETTINGS_MESSAGES.span],
      [{ defaultPackageMinutes: 20 }, 'defaultPackageMinutes', SETTINGS_MESSAGES.minutes],
      [{ defaultPackageMinutes: 0 }, 'defaultPackageMinutes', SETTINGS_MESSAGES.minutes],
      [{ defaultPackageMinutes: 135 }, 'defaultPackageMinutes', SETTINGS_MESSAGES.minutes],
      [{ defaultPackageMinutes: '30' }, 'defaultPackageMinutes', SETTINGS_MESSAGES.minutes],
      [{ accentColor: '#ff0000' }, 'accentColor', SETTINGS_MESSAGES.accent],
      [{ accentColor: '--color-ink' }, 'accentColor', SETTINGS_MESSAGES.accent],
      [{ reducedMotion: 'ja' }, 'reducedMotion', SETTINGS_MESSAGES.reducedMotion],
    ];
    for (const [patch, field, message] of cases) {
      const r = applySettingsPatch(base, patch as never, NOW);
      expect(r, JSON.stringify(patch)).toEqual({ ok: false, field, message });
    }
    expect(() => applySettingsPatch(base, null as never, NOW)).not.toThrow();
  });
});

describe('Einstellungs-Dienste', () => {
  it('getSettings liefert ohne Datensatz die Standards, ohne zu schreiben', async () => {
    expect((await getSettings(db, opts())).dayStart).toBe('07:00');
    expect(await db.get('settings', APP_SETTINGS_ID)).toBeUndefined();
  });

  it('Änderung der Tageszeiten kommt im Kalender an (loadDayBounds)', async () => {
    expect(await loadDayBounds(db)).toEqual({ startMinutes: 420, endMinutes: 1200 });
    const r = await updateSettings(db, { dayStart: '06:30', dayEnd: '19:15' }, opts());
    expect(r.ok).toBe(true);
    expect(await loadDayBounds(db)).toEqual({ startMinutes: 390, endMinutes: 1155 });
  });

  it('ungültige Änderung speichert nichts', async () => {
    await updateSettings(db, { dayStart: '08:00' }, opts());
    const r = await updateSettings(db, { dayStart: '08:00', dayEnd: '10:00' }, opts());
    expect(r).toEqual({ ok: false, field: 'dayEnd', message: SETTINGS_MESSAGES.span });
    expect((await getSettings(db)).dayEnd).toBe('20:00');
  });

  it('alte Einstellungen ohne neue Felder bleiben gültig', async () => {
    const old: AppSettings = {
      id: APP_SETTINGS_ID,
      schemaVersion: SCHEMA_VERSIONS.appSettings,
      createdAt: NOW,
      updatedAt: NOW,
      dataBaseUrl: 'data/',
      dayStart: '07:00',
      dayEnd: '19:00',
      defaultPackageMinutes: 30,
      reducedMotion: false,
      lastIndexCheckAt: null,
      lastBackupAt: null,
    };
    await db.put('settings', old);
    const s = await getSettings(db);
    expect(s).toMatchObject({ ...old, accentColor: null, onboardingDraft: null });
    const r = await updateSettings(db, { accentColor: '--color-butter' }, opts());
    expect(r.ok && r.settings).toMatchObject({ dayEnd: '19:00', defaultPackageMinutes: 30, accentColor: '--color-butter' });
    expect(await loadDayBounds(db)).toEqual({ startMinutes: 420, endMinutes: 1140 });
  });

  it('markBackupDone merkt sich den Zeitpunkt', async () => {
    await markBackupDone(db, opts());
    expect((await getSettings(db)).lastBackupAt).toBe(NOW);
  });
});
