// Oeffnen der Datenbank inkl. Ausfuehrung ausstehender Migrationen.

import { openDB, type IDBPDatabase } from 'idb';
import { checkMigrationList, latestVersion, MIGRATIONS, type Migration, type MigrationDb, type MigrationTx } from './migrations';
import { DB_NAME, type EigenwaertsDB } from './schema';

export type EigenwaertsDatabase = IDBPDatabase<EigenwaertsDB>;

export interface OpenOptions {
  /** Nur fuer Tests: anderer Datenbankname. */
  name?: string;
  /** Nur fuer Tests: abweichende Migrationsliste. */
  migrations?: readonly Migration[];
}

export class MigrationError extends Error {
  constructor(
    message: string,
    readonly fromVersion: number,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'MigrationError';
  }
}

/** Oeffnet "eigenwaerts" und fuehrt fehlende Migrationen in einer einzigen Upgrade-Transaktion aus.
 *  Schlaegt eine Migration fehl, wird die Transaktion abgebrochen: die alte Version bleibt unveraendert. */
export async function openDatabase(options: OpenOptions = {}): Promise<EigenwaertsDatabase> {
  const migrations = options.migrations ?? MIGRATIONS;
  const problems = checkMigrationList(migrations);
  if (problems.length > 0) throw new MigrationError(problems.join(' '), 0);

  let failure: { error: unknown; from: number } | null = null;
  let opened: EigenwaertsDatabase | null = null;

  try {
    opened = await openDB<EigenwaertsDB>(options.name ?? DB_NAME, latestVersion(migrations), {
      upgrade(db, oldVersion, _newVersion, tx) {
        // Abbruch wird ueber openDB gemeldet; tx.done darf nicht unbehandelt ablehnen.
        tx.done.catch(() => undefined);
        const pending = migrations.filter((m) => m.version > oldVersion);
        const run = async () => {
          for (const m of pending) {
            await m.migrate(db as unknown as MigrationDb, tx as unknown as MigrationTx);
          }
        };
        run().catch((error: unknown) => {
          failure = { error, from: oldVersion };
          try {
            tx.abort();
          } catch {
            // Transaktion bereits beendet
          }
        });
      },
      blocking() {
        // Eine neuere App-Version (anderer Tab) will migrieren: Verbindung freigeben.
        opened?.close();
      },
    });
  } catch (error) {
    const f = failure as { error: unknown; from: number } | null;
    if (f) {
      const detail = f.error instanceof Error ? f.error.message : String(f.error);
      throw new MigrationError(`Datenbank-Migration fehlgeschlagen: ${detail}`, f.from, f.error);
    }
    throw error;
  }
  return opened;
}
