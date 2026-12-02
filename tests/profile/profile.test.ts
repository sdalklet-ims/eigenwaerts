import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, plans } from '../helpers';
import { NOW, TINY_PNG, opts, pngOfLength } from './helpers';
import { isAllowedAvatarImage, type EigenwaertsDatabase } from '../../src/storage';
import {
  AVATARS,
  AVATAR_IMAGE_MESSAGES,
  PROFILE_MESSAGES,
  computeScaledSize,
  isAvatarId,
  validateAvatarImage,
} from '../../src/features/profile/logic';
import {
  SUBJECT_MESSAGES,
  addSubject,
  archiveSubject,
  deleteSubject,
  getProfile,
  listSubjects,
  restoreSubject,
  setSubjectColor,
  updateProfile,
} from '../../src/features/profile/services';
import { importLocalWeekFile } from '../../src/features/homework/services';
import { AVATAR_IMAGE_MAX_LENGTH, SCHEMA_VERSIONS, USER_PROFILE_ID, type UserProfile } from '../../src/types';

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

describe('Profil-Dienste', () => {
  it('getProfile ohne Profil → null; updateProfile legt es an', async () => {
    expect(await getProfile(db)).toBeNull();
    const r = await updateProfile(db, { firstName: '  Test   Kind ', age: '9', grade: 3, interests: ['Lesen', 'lesen', ' Tiere '] }, opts());
    expect(r.ok).toBe(true);
    expect(await getProfile(db)).toMatchObject({
      id: USER_PROFILE_ID,
      firstName: 'Test Kind',
      age: 9,
      grade: 3,
      interests: ['Lesen', 'Tiere'],
      onboardingCompletedAt: null,
    });
  });

  it('ungültige Angaben → freundliche Meldung, nichts gespeichert', async () => {
    await updateProfile(db, { firstName: 'Testkind', age: 8 }, opts());
    const cases: Array<[object, string, string]> = [
      [{ age: 99 }, 'age', PROFILE_MESSAGES.age],
      [{ age: 'acht' }, 'age', PROFILE_MESSAGES.age],
      [{ grade: 0 }, 'grade', PROFILE_MESSAGES.grade],
      [{ firstName: 'x'.repeat(31) }, 'firstName', PROFILE_MESSAGES.name],
      [{ avatar: 'drache' }, 'avatar', PROFILE_MESSAGES.avatar],
      [{ avatarImage: 'data:image/gif;base64,AAAA' }, 'avatarImage', AVATAR_IMAGE_MESSAGES.type],
      [{ interests: 'Malen' }, 'interests', PROFILE_MESSAGES.interest],
    ];
    for (const [patch, field, message] of cases) {
      expect(await updateProfile(db, patch as never, opts())).toEqual({ ok: false, field, message });
    }
    expect(await getProfile(db)).toMatchObject({ firstName: 'Testkind', age: 8 });
  });

  it('Vorname darf leer sein, Alter/Klasse dürfen gelöscht werden', async () => {
    await updateProfile(db, { firstName: 'Testkind', age: 8, grade: 3 }, opts());
    const r = await updateProfile(db, { firstName: '', age: '', grade: null }, opts());
    expect(r.ok && r.profile).toMatchObject({ firstName: '', age: null, grade: null });
  });

  it('altes Profil ohne age/avatarImage bleibt gültig und wird ergänzt', async () => {
    const old: UserProfile = {
      id: USER_PROFILE_ID,
      schemaVersion: SCHEMA_VERSIONS.userProfile,
      createdAt: NOW,
      updatedAt: NOW,
      firstName: 'Testkind',
      grade: 3,
      avatar: 'fuchs',
      interests: ['Malen'],
      onboardingCompletedAt: NOW,
    };
    await db.put('profile', old);
    expect(await getProfile(db)).toEqual({ ...old, age: null, avatarImage: null });
    const r = await updateProfile(db, { avatar: 'pinguin' }, opts());
    expect(r.ok && r.profile).toMatchObject({ firstName: 'Testkind', grade: 3, avatar: 'pinguin', onboardingCompletedAt: NOW });
  });
});

describe('Avatar und Profilbild', () => {
  it('acht mitgelieferte Avatare', () => {
    expect(AVATARS.map((a) => a.id)).toEqual(['fuchs', 'katze', 'eule', 'baer', 'hase', 'pinguin', 'igel', 'delfin']);
    expect(isAvatarId('baer')).toBe(true);
    expect(isAvatarId('Bär')).toBe(false);
    expect(isAvatarId(null)).toBe(false);
  });

  it('Profilbild: Typ und Größe werden geprüft (gleich wie in der Datensicherung)', () => {
    const cases: Array<[unknown, boolean]> = [
      [TINY_PNG, true],
      ['data:image/jpeg;base64,/9j/AAAA', true],
      ['data:image/webp;base64,UklGRgAA', true],
      [pngOfLength(AVATAR_IMAGE_MAX_LENGTH), true],
      [pngOfLength(AVATAR_IMAGE_MAX_LENGTH + 1), false],
      ['data:image/gif;base64,R0lGOD', false],
      ['data:image/svg+xml;base64,PHN2Zz4=', false],
      ['data:text/html;base64,PGI+', false],
      ['https://example.org/bild.png', false],
      ['data:image/png;base64,<script>', false],
      [42, false],
    ];
    for (const [value, ok] of cases) {
      expect(validateAvatarImage(value).ok, String(value).slice(0, 40)).toBe(ok);
      expect(isAllowedAvatarImage(value)).toBe(ok);
    }
    expect(validateAvatarImage(pngOfLength(AVATAR_IMAGE_MAX_LENGTH + 1))).toEqual({ ok: false, message: AVATAR_IMAGE_MESSAGES.size });
  });

  it('computeScaledSize: Seitenverhältnis bleibt, nie vergrößern', () => {
    expect(computeScaledSize(1024, 768)).toEqual({ width: 256, height: 192 });
    expect(computeScaledSize(600, 1200)).toEqual({ width: 128, height: 256 });
    expect(computeScaledSize(100, 50)).toEqual({ width: 100, height: 50 });
    expect(computeScaledSize(4000, 10, 128)).toEqual({ width: 128, height: 1 });
    expect(computeScaledSize(0, 10)).toBeNull();
    expect(computeScaledSize(Number.NaN, 10)).toBeNull();
  });

  it('Profilbild speichern und wieder entfernen', async () => {
    expect((await updateProfile(db, { avatarImage: TINY_PNG }, opts())).ok).toBe(true);
    expect((await getProfile(db))?.avatarImage).toBe(TINY_PNG);
    await updateProfile(db, { avatarImage: null }, opts());
    expect((await getProfile(db))?.avatarImage).toBeNull();
  });
});

describe('Fächer verwalten', () => {
  it('hinzufügen ohne Dopplung (auch über Schreibweisen), Farbe ändern, archivieren', async () => {
    const r = await addSubject(db, 'Mathe', { ...opts(), importNames: ['Mathematik'], color: 'flieder' });
    expect(r.ok && r.subject).toMatchObject({ name: 'Mathe', color: '--color-lilac', importNames: ['Mathe', 'Mathematik'] });
    expect(await addSubject(db, 'mathematik', opts())).toEqual({ ok: false, message: SUBJECT_MESSAGES.exists });
    expect(await addSubject(db, '   ', opts())).toEqual({ ok: false, message: SUBJECT_MESSAGES.empty });
    expect(await addSubject(db, 'Werken', { ...opts(), color: 'grau' })).toEqual({ ok: false, message: SUBJECT_MESSAGES.color });
    if (!r.ok) return;
    const c = await setSubjectColor(db, r.subject.id, '--color-apricot', opts());
    expect(c.ok && c.subject.color).toBe('--color-apricot');
    expect((await setSubjectColor(db, r.subject.id, 'neon', opts())).ok).toBe(false);

    await archiveSubject(db, r.subject.id, opts());
    expect(await listSubjects(db)).toEqual([]);
    expect(await listSubjects(db, { includeArchived: true })).toHaveLength(1);
    // erneutes Hinzufuegen holt das archivierte Fach zurueck
    const again = await addSubject(db, 'Mathematik', opts());
    expect(again.ok && again.subject.id).toBe(r.subject.id);
    expect(again.ok && again.subject.archived).toBe(false);
    await archiveSubject(db, r.subject.id, opts());
    expect((await restoreSubject(db, r.subject.id, opts())).ok).toBe(true);
    expect(await listSubjects(db)).toHaveLength(1);
  });

  it('Fächer mit Aufgaben (oder im Lernprofil) werden nicht gelöscht', async () => {
    const o = opts(); // eine ID-Folge fuer alle Dienste
    await importLocalWeekFile(db, JSON.stringify(plans.kw49r1()), o);
    const subjects = await listSubjects(db);
    const mathe = subjects.find((s) => s.name === 'Mathematik')!;
    expect(await deleteSubject(db, mathe.id)).toEqual({ ok: false, message: SUBJECT_MESSAGES.hasTasks, canArchive: true });
    expect(await db.get('subjects', mathe.id)).toBeDefined();

    const free = await addSubject(db, 'Werken', o);
    expect(await listSubjects(db)).toHaveLength(subjects.length + 1);
    if (!free.ok) throw new Error('unerwartet');
    await db.put('learningProfiles', {
      id: 'lernprofil:x',
      schemaVersion: 1,
      createdAt: NOW,
      updatedAt: NOW,
      date: '2026-12-01',
      assessments: [],
      subjectAssessments: [{ subjectId: free.subject.id, value: 3 }],
      note: null,
    });
    expect((await deleteSubject(db, free.subject.id)).ok).toBe(false);
    await db.delete('learningProfiles', 'lernprofil:x');
    expect(await deleteSubject(db, free.subject.id)).toEqual({ ok: true });
    expect(await db.get('subjects', free.subject.id)).toBeUndefined();
  });
});
