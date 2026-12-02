// Tab „Ich“: grosse Kacheln mit Symbol und Text. Alles ist jederzeit aenderbar.
// Kein Elternbereich, keine Ueberwachung – das ist die Seite des Kindes.

import { useState } from 'react';
import '../../styles/onboarding.css';
import '../../styles/planner.css';
import '../../styles/profile.css';
import { Sheet } from '../calendar/ui/Sheet';
import { AvatarView } from '../onboarding/components';
import { greeting, nameOrNull } from './logic';
import { BackupSheet } from './ui/BackupSheet';
import { formatLongDateTime } from './ui/format';
import { LearningSheet } from './ui/LearningSheet';
import { PersonalizeSheet } from './ui/PersonalizeSheet';
import { ProfileSheet } from './ui/ProfileSheet';
import { SettingsSheet } from './ui/SettingsSheet';
import { useProfile } from './useProfile';

type TileId = 'profil' | 'einstellungen' | 'personalisierung' | 'lernprofil' | 'wochenbuch' | 'entdeckungen' | 'sicherung';

/** Ehrliche Platzhalter: diese Bereiche kommen in Phase 7. */
export const COMING_SOON = {
  wochenbuch: {
    title: '📔 Mein Wochenbuch',
    text: [
      'Hier entsteht dein Wochenbuch. Am Ende einer Woche kannst du hier festhalten, was gut lief und was du dir für die nächste Woche merken möchtest.',
      'Das kommt in einer späteren Version von eigenwärts. Bis dahin gibt es hier noch nichts zu sehen.',
    ],
  },
  entdeckungen: {
    title: '🔍 Meine Entdeckungen',
    text: [
      'Hier kannst du später sammeln, was du über dein Lernen herausfindest – nur aus dem, was du selbst eingetragen hast. Du entscheidest, ob eine Entdeckung für dich stimmt.',
      'Das kommt in einer späteren Version von eigenwärts. Noch gibt es hier nichts.',
    ],
  },
} as const;

export function ProfileScreen() {
  const { state } = useProfile();
  const [open, setOpen] = useState<TileId | null>(null);
  const p = state.profile;
  const name = nameOrNull(p?.firstName);
  const last = state.settings.lastBackupAt;

  const tiles: { id: TileId; icon: string; title: string; text: string; later?: boolean }[] = [
    { id: 'profil', icon: '🙂', title: 'Mein Profil', text: 'Name, Alter, Klasse, Interessen und Bild' },
    { id: 'einstellungen', icon: '⚙️', title: 'Einstellungen', text: 'Tageszeiten und Länge einer Lernzeit' },
    { id: 'personalisierung', icon: '🎨', title: 'Personalisierung', text: 'Lieblingsfarbe und Fächer' },
    { id: 'lernprofil', icon: '🌱', title: 'Lernprofil', text: 'Deine Antworten zu „Wie ich lerne“' },
    { id: 'wochenbuch', icon: '📔', title: 'Mein Wochenbuch', text: 'Kommt später', later: true },
    { id: 'entdeckungen', icon: '🔍', title: 'Meine Entdeckungen', text: 'Kommt später', later: true },
    {
      id: 'sicherung',
      icon: '💾',
      title: 'Datensicherung',
      text: last ? `Zuletzt gesichert am ${formatLongDateTime(last)}` : 'Noch keine Sicherung gespeichert',
    },
  ];

  const close = () => setOpen(null);

  return (
    <section className="me" aria-labelledby="me-title" data-status={state.status}>
      <header className="me__head">
        <AvatarView avatarId={p?.avatar ?? null} imageSrc={p?.avatarImage ?? null} size={88} name={name ?? undefined} initial={name ?? undefined} />
        <div className="me__intro">
          <h1 id="me-title" className="me__title" data-greeting="">
            {greeting(name, 'ich')}
          </h1>
          <p className="me__hint">Das kannst du jederzeit ändern.</p>
        </div>
      </header>

      <ul className="me__tiles">
        {tiles.map((t) => (
          <li key={t.id}>
            <button type="button" className={`me-tile me-tile--${t.id}${t.later ? ' me-tile--later' : ''}`} data-tile={t.id} onClick={() => setOpen(t.id)}>
              <span className="me-tile__icon" aria-hidden="true">
                {t.icon}
              </span>
              <span className="me-tile__body">
                <span className="me-tile__title">{t.title}</span>
                <span className="me-tile__text">{t.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {open === 'profil' && <ProfileSheet onClose={close} />}
      {open === 'einstellungen' && <SettingsSheet onClose={close} />}
      {open === 'personalisierung' && <PersonalizeSheet onClose={close} />}
      {open === 'lernprofil' && <LearningSheet onClose={close} />}
      {open === 'sicherung' && <BackupSheet onClose={close} />}
      {(open === 'wochenbuch' || open === 'entdeckungen') && (
        <Sheet name={open} title={COMING_SOON[open].title} onClose={close}>
          {COMING_SOON[open].text.map((line) => (
            <p key={line} className="sheet__text">
              {line}
            </p>
          ))}
          <div className="sheet__actions">
            <span />
            <button type="button" className="btn btn--primary" data-action="close" onClick={close}>
              Okay
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
