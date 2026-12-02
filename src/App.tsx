import { useState } from 'react';
import { useUpdatePrompt } from './hooks/useUpdatePrompt';
import { DatabaseProvider } from './hooks/DatabaseProvider';
import { WeekPlanner } from './features/calendar/WeekPlanner';
import { HomeworkScreen } from './features/homework/HomeworkScreen';
import { StartupWeekCheck } from './features/homework/StartupWeekCheck';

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
  const [tab, setTab] = useState<Tab>('woche');
  const { updateReady, applyUpdate, dismiss } = useUpdatePrompt();
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="app">
      {updateReady && (
        <div className="update-banner" role="status">
          <span>Es gibt eine neue Version von eigenwärts.</span>
          <button type="button" onClick={applyUpdate}>Jetzt aktualisieren</button>
          <button type="button" onClick={dismiss}>Später</button>
        </div>
      )}
      <main className={`app__main${tab === 'woche' || tab === 'aufgaben' ? ' app__main--fill' : ''}`}>
        <DatabaseProvider>
          <StartupWeekCheck />
          {tab === 'woche' ? (
            <WeekPlanner />
          ) : tab === 'aufgaben' ? (
            <HomeworkScreen />
          ) : (
            <>
              <h1 className="app__title">{current.icon} {current.label}</h1>
              <p className="app__note">
                Dieser Bereich wird in {current.phase} gebaut. Die technische Grundlage steht.
              </p>
            </>
          )}
        </DatabaseProvider>
      </main>
      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tabbar__item"
            aria-current={t.id === tab ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            <span aria-hidden="true">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
