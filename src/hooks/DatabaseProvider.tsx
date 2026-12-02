// Oeffnet die IndexedDB genau einmal pro Seite und stellt sie per Kontext bereit.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { openDatabase, type EigenwaertsDatabase } from '../storage';

let shared: Promise<EigenwaertsDatabase> | null = null;

/** Gemeinsame Verbindung (auch unter StrictMode nur ein openDatabase). */
export function getSharedDatabase(): Promise<EigenwaertsDatabase> {
  if (!shared) {
    shared = openDatabase();
    shared.catch(() => {
      shared = null; // naechster Versuch darf neu oeffnen
    });
  }
  return shared;
}

const DatabaseContext = createContext<EigenwaertsDatabase | null>(null);

type OpenState = { status: 'opening' } | { status: 'open'; db: EigenwaertsDatabase } | { status: 'failed' };

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpenState>({ status: 'opening' });

  useEffect(() => {
    let alive = true;
    getSharedDatabase().then(
      (db) => alive && setState({ status: 'open', db }),
      () => alive && setState({ status: 'failed' }),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (state.status === 'opening') {
    return <p className="app__note" role="status">Einen Moment, dein Plan wird geöffnet …</p>;
  }
  if (state.status === 'failed') {
    return (
      <p className="app__note" role="alert">
        Dein Plan konnte gerade nicht geöffnet werden. Lade die Seite bitte noch einmal neu.
      </p>
    );
  }
  return <DatabaseContext.Provider value={state.db}>{children}</DatabaseContext.Provider>;
}

/** Die geoeffnete Datenbank. Nur innerhalb von DatabaseProvider verwenden. */
export function useDatabase(): EigenwaertsDatabase {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('useDatabase braucht einen DatabaseProvider.');
  return db;
}
