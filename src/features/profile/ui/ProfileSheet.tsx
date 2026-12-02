// „Mein Profil“: Vorname, Alter, Klasse, Interessen, Avatar/Profilbild. Jede Aenderung wird
// sofort gespeichert (updateProfile); ungueltige Angaben bekommen eine freundliche Meldung.

import { useState } from 'react';
import { Sheet } from '../../calendar/ui/Sheet';
import { AvatarPicker, NameField, NumberChoice, isAvatarId } from '../../onboarding/components';
import { AGE_OPTIONS, GRADE_OPTIONS, INTRO_FIELDS } from '../../onboarding/logic';
import { InterestChips } from '../../onboarding/InterestChips';
import type { ProfilePatch } from '../logic';
import { useProfile } from '../useProfile';
import { usePhotoPicker } from './usePhotoPicker';

const lower = (s: string) => s.trim().toLocaleLowerCase('de');

export function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { state, store } = useProfile();
  const p = state.profile;
  const [name, setName] = useState(p?.firstName ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const interests = p?.interests ?? [];

  const save = async (patch: ProfilePatch) => {
    const r = await store.updateProfile(patch);
    setMessage(r.ok ? null : r.message);
  };
  const photo = usePhotoPicker((dataUrl) => void save({ avatarImage: dataUrl }));

  const toggleInterest = (label: string) => {
    const has = interests.some((i) => lower(i) === lower(label));
    void save({ interests: has ? interests.filter((i) => lower(i) !== lower(label)) : [...interests, label] });
  };

  return (
    <Sheet name="profil" title="🙂 Mein Profil" onClose={onClose}>
      <p className="sheet__text">Das kannst du jederzeit ändern.</p>
      <NameField
        value={name}
        label={INTRO_FIELDS.firstName.label}
        hint={INTRO_FIELDS.firstName.hint}
        onChange={(value) => {
          setName(value);
          void save({ firstName: value });
        }}
      />
      <div className="me-pair">
        <div className="onb-group">
          <NumberChoice
            min={AGE_OPTIONS[0] ?? 6}
            max={AGE_OPTIONS[AGE_OPTIONS.length - 1] ?? 11}
            value={p?.age ?? null}
            label={INTRO_FIELDS.age.label}
            suffix="Jahre"
            onChange={(age) => void save({ age })}
          />
          {p?.age != null && (
            <button type="button" className="onb-btn onb-btn--text" onClick={() => void save({ age: null })}>
              Doch nicht sagen
            </button>
          )}
        </div>
        <div className="onb-group">
          <NumberChoice
            min={GRADE_OPTIONS[0] ?? 1}
            max={GRADE_OPTIONS[GRADE_OPTIONS.length - 1] ?? 4}
            value={p?.grade ?? null}
            label={INTRO_FIELDS.grade.label}
            suffix="Klasse"
            onChange={(grade) => void save({ grade })}
          />
          {p?.grade != null && (
            <button type="button" className="onb-btn onb-btn--text" onClick={() => void save({ grade: null })}>
              Doch nicht sagen
            </button>
          )}
        </div>
      </div>
      <h3 className="onb-subhead">Was machst du gerne?</h3>
      <InterestChips
        interests={interests}
        onToggle={toggleInterest}
        onAdd={(label) => {
          if (!interests.some((i) => lower(i) === lower(label))) void save({ interests: [...interests, label] });
        }}
        onRemove={(label) => void save({ interests: interests.filter((i) => lower(i) !== lower(label)) })}
      />
      <h3 className="onb-subhead">Dein Bild</h3>
      <AvatarPicker
        avatarId={isAvatarId(p?.avatar) ? p.avatar : null}
        imageSrc={p?.avatarImage ?? null}
        name={p?.firstName ?? ''}
        onSelect={(avatar) => void save({ avatar, avatarImage: null })}
        onPickPhoto={photo.open}
        onRemovePhoto={() => void save({ avatarImage: null })}
      />
      {photo.input}
      {photo.busy && <p className="sheet__hint-note" role="status">Einen Moment, das Bild wird kleiner gemacht …</p>}
      {(photo.error ?? message) && (
        <p className="sheet__message sheet__message--shown" role="alert">
          {photo.error ?? message}
        </p>
      )}
      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          Fertig
        </button>
      </div>
    </Sheet>
  );
}
