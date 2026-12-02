import { useId } from 'react';
import '../../../styles/onboarding.css';
import { AvatarView } from './AvatarView';
import { OnbCheck } from './OnbCheck';
import { AVATAR_IDS, AVATAR_LABELS, AvatarArt, type AvatarId } from './avatars';

export interface AvatarPickerProps {
  avatarId: AvatarId | null;
  imageSrc?: string | null;
  onSelect: (id: AvatarId) => void;
  /** Nur Callback. Die Bildverarbeitung passiert außerhalb dieses Bausteins. */
  onPickPhoto: () => void;
  /** Fehlt der Wert, erscheint kein „Foto entfernen“. */
  onRemovePhoto?: () => void;
  name?: string;
}

/** Auswahl eines Avatars oder eines eigenen Fotos. */
export function AvatarPicker({ avatarId, imageSrc, onSelect, onPickPhoto, onRemovePhoto, name }: AvatarPickerProps) {
  const groupName = useId();
  const hasPhoto = Boolean(imageSrc);

  return (
    <div className="onb-avatar-picker">
      <div className="onb-avatar-grid" role="radiogroup" aria-label="Avatar wählen">
        {AVATAR_IDS.map((id) => (
          <label key={id} className="onb-option onb-avatar-option">
            <input
              type="radio"
              className="onb-option__input"
              name={groupName}
              value={id}
              checked={!hasPhoto && avatarId === id}
              onChange={() => onSelect(id)}
            />
            <AvatarArt id={id} className="onb-avatar-option__art" />
            <span className="onb-avatar-option__name">{AVATAR_LABELS[id]}</span>
            <OnbCheck className="onb-option__mark" size={26} />
          </label>
        ))}
      </div>

      <div className="onb-photo">
        {hasPhoto ? <AvatarView imageSrc={imageSrc} size={72} name={name} /> : null}
        <button type="button" className="onb-btn onb-btn--secondary" onClick={onPickPhoto}>
          Eigenes Foto
        </button>
        {hasPhoto && onRemovePhoto ? (
          <button type="button" className="onb-btn" onClick={onRemovePhoto}>
            Foto entfernen
          </button>
        ) : null}
      </div>
      <p className="onb-hint">Dein Bild bleibt nur auf diesem iPad.</p>
    </div>
  );
}
