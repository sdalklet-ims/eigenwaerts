// Tab „Ich“: grosse Kacheln mit Symbol und Text. Alles ist jederzeit aenderbar.
// Kein Elternbereich, keine Ueberwachung – das ist die Seite des Kindes.

import { useState } from 'react';
import '../../styles/onboarding.css';
import '../../styles/planner.css';
import '../../styles/profile.css';
import { AvatarView } from '../onboarding/components';
import { greeting, nameOrNull } from './logic';
import { BackupSheet } from './ui/BackupSheet';
import { formatLongDateTime } from './ui/format';
import { LearningSheet } from './ui/LearningSheet';
import { PersonalizeSheet } from './ui/PersonalizeSheet';
import { ProfileSheet } from './ui/ProfileSheet';
import { SettingsSheet } from './ui/SettingsSheet';
import { useProfile } from './useProfile';
import { INSIGHT_TEXTS, INSIGHT_UI_TEXTS, WEEKBOOK_TEXTS, WEEKBOOK_UI_TEXTS } from '../weekbook/logic';
import { CheckInInvite, CheckInSheet, InsightsSheet, WeekbookSheet, useLearningCheckIn, usePostponeCheckIn } from '../weekbook/ui';

type TileId = 'profil' | 'einstellungen' | 'personalisierung' | 'lernprofil' | 'wochenbuch' | 'entdeckungen' | 'sicherung' | 'entwicklung';

export function ProfileScreen() {
  const { state } = useProfile();
  const [open, setOpen] = useState<TileId | null>(null);
  const p = state.profile;
  const name = nameOrNull(p?.firstName);
  const last = state.settings.lastBackupAt;
  const { checkIn, reload: reloadCheckIn } = useLearningCheckIn();
  const postpone = usePostponeCheckIn();

  const tiles: { id: Exclude<TileId, 'entwicklung'>; icon: string; title: string; text: string }[] = [
    { id: 'profil', icon: '🙂', title: 'Mein Profil', text: 'Name, Alter, Klasse, Interessen und Bild' },
    { id: 'einstellungen', icon: '⚙️', title: 'Einstellungen', text: 'Tageszeiten und Länge einer Lernzeit' },
    { id: 'personalisierung', icon: '🎨', title: 'Personalisierung', text: 'Lieblingsfarbe und Fächer' },
    { id: 'lernprofil', icon: '🌱', title: 'Lernprofil', text: 'Deine Antworten zu „Wie ich lerne“' },
    { id: 'wochenbuch', icon: '📔', title: WEEKBOOK_TEXTS.title, text: WEEKBOOK_UI_TEXTS.tile },
    { id: 'entdeckungen', icon: '🔍', title: INSIGHT_TEXTS.title, text: INSIGHT_UI_TEXTS.tile },
    {
      id: 'sicherung',
      icon: '💾',
      title: 'Datensicherung',
      text: last ? `Zuletzt gesichert am ${formatLongDateTime(last)}` : 'Noch keine Sicherung gespeichert',
    },
  ];

  const close = () => {
    setOpen(null);
    reloadCheckIn(); // z. B. nach neuen Antworten im Lernprofil
  };
  const showInvite = checkIn?.due === true && checkIn.questions.length > 0;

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

      {showInvite && (
        <div className="me__invite">
          <CheckInInvite
            onAccept={() => setOpen('entwicklung')}
            onLater={() => {
              void postpone().then(reloadCheckIn);
            }}
          />
        </div>
      )}

      <ul className="me__tiles">
        {tiles.map((t) => (
          <li key={t.id}>
            <button type="button" className={`me-tile me-tile--${t.id}`} data-tile={t.id} onClick={() => setOpen(t.id)}>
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
      {open === 'wochenbuch' && <WeekbookSheet onClose={close} />}
      {open === 'entdeckungen' && <InsightsSheet onClose={close} />}
      {open === 'entwicklung' && checkIn && (
        <CheckInSheet
          questions={checkIn.questions}
          onClose={close}
        />
      )}
    </section>
  );
}
