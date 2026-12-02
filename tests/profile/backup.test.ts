import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, makePackage } from '../helpers';
import { NOW, TINY_PNG, opts, pngOfLength } from './helpers';
import { backupToJson, exportAll, importAll, importAllFromJson, openDatabase, type EigenwaertsDatabase } from '../../src/storage';
import { updateProfile, getProfile } from '../../src/features/profile/services';
import { saveDraft } from '../../src/features/onboarding/services';
import { initialOnboardingState, onboardingReducer } from '../../src/features/onboarding/logic';
import { AVATAR_IMAGE_MAX_LENGTH, USER_PROFILE_ID, type UserProfile } from '../../src/types';

let db: EigenwaertsDatabase;
beforeEach(async () => {
  db = await freshDb();
});

describe('Datensicherung mit Profilbild (Whitelist)', () => {
  it('Round-Trip: das Profilbild bleibt erhalten, andere Bilder werden entfernt', async () => {
    await updateProfile(db, { firstName: 'Testkind', avatarImage: TINY_PNG }, opts());
    await db.put('assignmentPackages', {
      ...makePackage('paket:foto', 'a', '2026-KW49', [1]),
      ...({ vorschau: 'data:image/png;base64,AAAA' } as object),
    });
    // auch ein Bild im Onboarding-Entwurf wird nicht mitgesichert
    const draft = onboardingReducer(initialOnboardingState(), { type: 'profilbild', dataUrl: TINY_PNG }).draft;
    await saveDraft(db, draft, opts());

    const json = backupToJson(await exportAll(db, NOW));
    expect(json.split('data:image').length - 1).toBe(1); // genau ein Bild: das Profilbild
    const parsed = JSON.parse(json);
    expect(parsed.stores.profile[0].avatarImage).toBe(TINY_PNG);
    expect(parsed.stores.assignmentPackages[0].vorschau).toBeUndefined();
    expect(parsed.stores.settings[0].onboardingDraft.avatarImage).toBeUndefined();

    const target = await openDatabase({ name: 'eigenwaerts-ziel-profilbild' });
    expect((await importAllFromJson(target, json)).ok).toBe(true);
    expect((await getProfile(target))?.avatarImage).toBe(TINY_PNG);
    expect(await exportAll(target, NOW)).toEqual(parsed);
    target.close();
  });

  it('zu große oder falsche Profilbilder werden weder exportiert noch importiert', async () => {
    const tooBig = pngOfLength(AVATAR_IMAGE_MAX_LENGTH + 10);
    const profile = (avatarImage: string): UserProfile => ({
      id: USER_PROFILE_ID,
      schemaVersion: 1,
      createdAt: NOW,
      updatedAt: NOW,
      firstName: 'Testkind',
      grade: null,
      avatar: null,
      interests: [],
      onboardingCompletedAt: null,
      avatarImage,
    });
    // direkt gespeichert (am Dienst vorbei) – der Export filtert trotzdem
    await db.put('profile', profile(tooBig));
    let backup = await exportAll(db, NOW);
    expect(backup.stores.profile?.[0]).not.toHaveProperty('avatarImage');
    await db.put('profile', profile('data:image/gif;base64,R0lGOD'));
    backup = await exportAll(db, NOW);
    expect(backup.stores.profile?.[0]).not.toHaveProperty('avatarImage');

    // eine manipulierte Sicherung: Bild an falscher Stelle / zu gross → beim Import entfernt
    const manipulated = JSON.parse(JSON.stringify(backup));
    manipulated.stores.profile[0].avatarImage = tooBig;
    manipulated.stores.subjects = [
      { id: 'fach:x', schemaVersion: 1, createdAt: NOW, updatedAt: NOW, name: 'Kunst', shortName: null, color: '--color-sky', icon: TINY_PNG, importNames: [], archived: false },
    ];
    expect((await importAll(db, manipulated)).ok).toBe(true);
    expect((await db.get('profile', USER_PROFILE_ID))?.avatarImage).toBeUndefined();
    expect((await db.get('subjects', 'fach:x'))?.icon).toBeUndefined();
  });

  it('Sicherungen ohne Profilbild (älterer Stand) lassen sich weiterhin zurückholen', async () => {
    await updateProfile(db, { firstName: 'Testkind' }, opts());
    const backup = JSON.parse(JSON.stringify(await exportAll(db, NOW)));
    delete backup.stores.profile[0].avatarImage;
    delete backup.stores.profile[0].age;
    expect((await importAll(db, backup)).ok).toBe(true);
    expect(await getProfile(db)).toMatchObject({ firstName: 'Testkind', age: null, avatarImage: null });
  });
});
