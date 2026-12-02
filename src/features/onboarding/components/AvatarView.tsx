import '../../../styles/onboarding.css';
import { AVATAR_LABELS, AvatarArt, isAvatarId } from './avatars';

export interface AvatarViewProps {
  avatarId?: string | null;
  /** Eigenes Foto (Data-URL oder Objekt-URL). Hat Vorrang vor dem Avatar. */
  imageSrc?: string | null;
  /** Kantenlänge in px. */
  size?: number;
  /** Vorname, für den Alternativtext. */
  name?: string;
  /** Anfangsbuchstabe für den Platzhalter ohne Auswahl. */
  initial?: string;
}

/** Rundes Profilbild: eigenes Foto, gewählter Avatar oder neutraler Platzhalter. */
export function AvatarView({ avatarId, imageSrc, size = 64, name, initial }: AvatarViewProps) {
  const style = { width: size, height: size };
  const trimmedName = name?.trim();
  const personLabel = trimmedName ? `Profilbild von ${trimmedName}` : 'Profilbild';

  if (imageSrc) {
    return (
      <div className="onb-avatar" style={style}>
        <img className="onb-avatar__img" src={imageSrc} alt={personLabel} width={size} height={size} />
      </div>
    );
  }

  if (isAvatarId(avatarId)) {
    return (
      <div className="onb-avatar" style={style} role="img" aria-label={`Avatar: ${AVATAR_LABELS[avatarId]}`}>
        <AvatarArt id={avatarId} className="onb-avatar__art" />
      </div>
    );
  }

  const letter = (initial ?? '').trim().charAt(0).toLocaleUpperCase('de-DE');
  return (
    <div
      className="onb-avatar onb-avatar--fallback"
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      role="img"
      aria-label={trimmedName ? personLabel : 'Noch kein Avatar gewählt'}
    >
      {letter !== '' ? (
        <span aria-hidden="true">{letter}</span>
      ) : (
        <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="8.5" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M4 21 Q4 14 12 14 Q20 14 20 21" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
