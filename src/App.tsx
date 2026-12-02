import { useEffect, useState } from 'react';
import { useUpdatePrompt } from './hooks/useUpdatePrompt';
import { DatabaseProvider } from './hooks/DatabaseProvider';
import { WeekPlanner } from './features/calendar/WeekPlanner';
import { ExamsScreen } from './features/exams/ExamsScreen';
import { HomeworkScreen } from './features/homework/HomeworkScreen';
import { StartupWeekCheck } from './features/homework/StartupWeekCheck';
import { AvatarView } from './features/onboarding/components';
import { OnboardingFlow } from './features/onboarding/OnboardingFlow';
import { ProfileScreen } from './features/profile/ProfileScreen';
import { applyAccentColor } from './features/profile/state/accent';
import { Greeting } from './features/profile/ui/Greeting';
import { useProfile } from './features/profile/useProfile';

type Tab = 'woche' | 'aufgaben' | 'arbeiten' | 'heute' | 'ich';

// Feste Navigation (Produktkonzept §7). Symbole + Text, nie nur Farbe.
const TABS: { id: Tab; label: string; icon: string; phase: string }[] = [
  { id: 'woche', label: 'Woche', icon: '🗓️', phase: 'Phase 2' },
  { id: 'aufgaben', label: 'Aufgaben', icon: '📚', phase: 'Phase 3' },
  { id: 'arbeiten', label: 'Arbeiten', icon: '✏️', phase: 'Phase 5' },
  { id: 'heute', label: 'Heute', icon: '☀️', phase: 'Phase 6' },
  { id: 'ich', label: 'Ich', icon: '🌱', phase: 'Phase 4' },
];

export function App() {
  const { updateReady, applyUpdate, dismiss } = useUpdatePrompt();
  return (
    <div className="app">
      {updateReady && (
        <div className="update-banner" role="status">
          <span>Es gibt eine neue Version von eigenwärts.</span>
          <button type="button" onClick={applyUpdate}>Jetzt aktualisieren</button>
          <button type="button" onClick={dismiss}>Später</button>
        </div>
      )}
      <DatabaseProvider>
        <AppContent />
      </DatabaseProvider>
    </div>
  );
}

/** Erster Start: Kennenlernreise; danach die App mit Navigation. */
function AppContent() {
  const { state, store } = useProfile();
  const accent = state.settings.accentColor ?? null;
  const ready = state.status === 'ready';

  // Lieblingsfarbe als --accent am Wurzelelement: beim Start und sofort nach jeder Änderung.
  useEffect(() => {
    if (ready) applyAccentColor(accent);
  }, [accent, ready]);

  if (state.status === 'loading') {
    return (
      <main className="app__main">
        <p className="app__note" role="status">Einen Moment, dein Plan wird geöffnet …</p>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main className="app__main">
        <p className="app__note" role="alert">Dein Plan konnte gerade nicht geöffnet werden. Lade die Seite bitte noch einmal neu.</p>
      </main>
    );
  }
  if (!state.onboardingCompleted) {
    return (
      <main className="app__main app__main--onboarding">
        <OnboardingFlow onDone={() => void store.reload()} />
      </main>
    );
  }
  return <AppShell />;
}

function AppShell() {
  const [tab, setTab] = useState<Tab>('woche');
  // Aus dem Kalender zu einer Klassenarbeit springen (Tageshinweis/Zeitmarke antippen).
  const [focusExam, setFocusExam] = useState<string | null>(null);
  const { state } = useProfile();
  const current = TABS.find((t) => t.id === tab)!;
  const p = state.profile;
  const hasPicture = Boolean(p?.avatarImage || p?.avatar);

  return (
    <>
      <main className={`app__main${tab === 'woche' || tab === 'aufgaben' || tab === 'arbeiten' ? ' app__main--fill' : ''}`}>
        <StartupWeekCheck />
        {tab === 'woche' ? (
          <WeekPlanner
            onOpenExam={(examId) => {
              setFocusExam(examId);
              setTab('arbeiten');
            }}
          />
        ) : tab === 'aufgaben' ? (
          <HomeworkScreen />
        ) : tab === 'arbeiten' ? (
          <ExamsScreen focusExamId={focusExam} />
        ) : tab === 'ich' ? (
          <ProfileScreen />
        ) : (
          <>
            <Greeting kontext="heute" />
            <h1 className="app__title">{current.icon} {current.label}</h1>
            <p className="app__note">
              Dieser Bereich wird in {current.phase} gebaut. Die technische Grundlage steht.
            </p>
          </>
        )}
      </main>
      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tabbar__item"
            aria-current={t.id === tab ? 'page' : undefined}
            data-tab={t.id}
            onClick={() => {
              setFocusExam(null);
              setTab(t.id);
            }}
          >
            {t.id === 'ich' && hasPicture ? (
              <span className="tabbar__avatar" aria-hidden="true">
                <AvatarView avatarId={p?.avatar ?? null} imageSrc={p?.avatarImage ?? null} size={24} />
              </span>
            ) : (
              <span aria-hidden="true">{t.icon}</span>
            )}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
