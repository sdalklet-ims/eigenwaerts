// React-Anbindung der Kennenlernreise: eine Sitzung pro Anzeige, Zustand per useSyncExternalStore.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { OnboardingSession, type SessionState } from './state/session';

export function useOnboarding(): { state: SessionState; session: OnboardingSession } {
  const db = useDatabase();
  const [session] = useState(() => new OnboardingSession(db));
  useEffect(() => {
    void session.start();
  }, [session]);
  const state = useSyncExternalStore(session.subscribe, session.getState);
  return { state, session };
}
