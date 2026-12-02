// React-Anbindung des Profil-Stores (ein Store pro Datenbank und Seite).

import { useEffect, useSyncExternalStore } from 'react';
import { useDatabase } from '../../hooks/DatabaseProvider';
import { sharedProfileStore, type ProfileState, type ProfileStore } from './state/profileStore';

export function useProfile(): { state: ProfileState; store: ProfileStore } {
  const db = useDatabase();
  const store = sharedProfileStore(db);
  useEffect(() => {
    void store.init();
  }, [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState);
  return { state, store };
}
