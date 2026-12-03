// Vollstaendige Datensicherung der lokalen Datenbank als JSON (Export/Import).
// Enthaelt nur DB-Inhalte, nie Fotos oder andere Binaerdaten – einzige Ausnahme ist das
// eigene Profilbild des Kindes (UserProfile.avatarImage, Whitelist, groessenbegrenzt),
// weil die Sicherung eine lokale Datei der Familie ist und nie ins Repo gelangt.

import type { ValidateFunction } from 'ajv';
import {
  AVATAR_IMAGE_MAX_LENGTH,
  AVATAR_IMAGE_TYPES,
  SCHEMA_VERSIONS,
  USER_PROFILE_ID,
  type IsoDateTime,
} from '../types';
import { getAjv, parseJson, translateAjvErrors, type ValidationIssue } from '../utils/validation';
import type { EigenwaertsDatabase } from './db';
import { checkBackupRecordFields } from './backupFields';
import { latestVersion } from './migrations';
import { STORE_ENTITY, STORE_NAMES, type StoreName } from './schema';

export const BACKUP_FORMAT = 'eigenwaerts-backup';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  /** Version dieses Export-Formats. */
  schemaVersion: number;
  exportedAt: IsoDateTime;
  /** IndexedDB-Version zum Zeitpunkt des Exports. */
  dbVersion: number;
  stores: Partial<Record<StoreName, Record<string, unknown>[]>>;
}

/**
 * Migrationen des Export-Formats (aeltere Sicherungen → aktuelles Format).
 * Eintrag `from: n` hebt eine Sicherung von Version n auf n + 1.
 */
export const BACKUP_MIGRATIONS: ReadonlyArray<{ from: number; migrate(b: BackupFile): BackupFile }> = [];

/** Felder, die fuer Indizes/Abfragen als Text vorhanden sein muessen. */
const REQUIRED_TEXT_FIELDS: Partial<Record<StoreName, string[]>> = {
  weekSnapshots: ['weekId'],
  assignments: ['weekId', 'source'],
  exams: ['date', 'source'],
  importConflicts: ['weekId', 'targetId', 'status', 'kind'],
  assignmentPackages: ['assignmentId', 'weekId', 'status'],
  examLearningPackages: ['examId', 'status'],
  calendarEvents: ['date'],
  hortContainers: ['date'],
  dailyReflections: ['date'],
  learningProfiles: ['date'],
  examReflections: ['examId'],
  weeklyReflections: ['weekId'],
  insights: ['status'],
};

const recordSchema = {
  type: 'object',
  required: ['id', 'schemaVersion', 'createdAt', 'updatedAt'],
  properties: {
    id: { type: 'string', minLength: 1 },
    schemaVersion: { type: 'integer', minimum: 1 },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const backupSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['format', 'schemaVersion', 'exportedAt', 'dbVersion', 'stores'],
  properties: {
    format: { const: BACKUP_FORMAT },
    schemaVersion: { type: 'integer', minimum: 1 },
    exportedAt: { type: 'string', format: 'date-time' },
    dbVersion: { type: 'integer', minimum: 1 },
    stores: {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(STORE_NAMES.map((s) => [s, { type: 'array', items: recordSchema }])),
    },
  },
};

let backupValidator: ValidateFunction<BackupFile> | null = null;
function getBackupValidator(): ValidateFunction<BackupFile> {
  backupValidator ??= getAjv().compile<BackupFile>(backupSchema);
  return backupValidator;
}

function isBinary(value: unknown): boolean {
  return (
    (typeof Blob !== 'undefined' && value instanceof Blob) ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    (typeof value === 'string' && /^data:(image|video)\//i.test(value))
  );
}

const AVATAR_IMAGE_RE = /^data:([a-z]+\/[a-z0-9.+-]+);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Erlaubtes Profilbild: Data-URL (jpeg/png/webp, base64) mit hoechstens AVATAR_IMAGE_MAX_LENGTH Zeichen. */
export function isAllowedAvatarImage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > AVATAR_IMAGE_MAX_LENGTH) return false;
  const m = AVATAR_IMAGE_RE.exec(value);
  return m !== null && (AVATAR_IMAGE_TYPES as readonly string[]).includes(m[1] ?? '');
}

/**
 * Whitelist: das einzige Bild, das in die Sicherung darf (und wieder hinein), ist
 * profile[USER_PROFILE_ID].avatarImage – und nur, wenn es die Grenzen einhaelt.
 */
function sanitizeRecord(store: StoreName, record: unknown): Record<string, unknown> {
  const clean = sanitize(record) as Record<string, unknown>;
  if (store === 'profile' && record !== null && typeof record === 'object') {
    const original = record as Record<string, unknown>;
    if (original.id === USER_PROFILE_ID && isAllowedAvatarImage(original.avatarImage)) clean.avatarImage = original.avatarImage;
  }
  return clean;
}

/** Tiefe JSON-Kopie ohne Binaerdaten (Fotos o.ae. gelangen nie in die Sicherung). */
function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => !isBinary(v)).map(sanitize);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined && !isBinary(v))
        .map(([k, v]) => [k, sanitize(v)]),
    );
  }
  return value;
}

/** Exportiert alle lokalen Daten. */
export async function exportAll(db: EigenwaertsDatabase, now: IsoDateTime = new Date().toISOString()): Promise<BackupFile> {
  const tx = db.transaction(STORE_NAMES, 'readonly');
  const entries = await Promise.all(
    STORE_NAMES.map(async (name) => [name, (await tx.objectStore(name).getAll()).map((r) => sanitizeRecord(name, r))] as const),
  );
  await tx.done;
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now,
    dbVersion: db.version,
    stores: Object.fromEntries(entries) as BackupFile['stores'],
  };
}

export function backupToJson(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

export type BackupImportResult =
  | { ok: true; counts: Partial<Record<StoreName, number>> }
  | { ok: false; errors: ValidationIssue[] };

/** Prueft eine Sicherung und hebt sie bei Bedarf auf das aktuelle Format. Wirft nie. */
export function validateBackup(input: unknown): { ok: true; backup: BackupFile } | { ok: false; errors: ValidationIssue[] } {
  const validate = getBackupValidator();
  if (!validate(input)) return { ok: false, errors: translateAjvErrors(validate.errors, input) };

  let backup: BackupFile = input;
  if (backup.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [{ path: 'schemaVersion', message: 'Diese Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.' }],
    };
  }
  if (backup.dbVersion > latestVersion()) {
    return {
      ok: false,
      errors: [{ path: 'dbVersion', message: 'Diese Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.' }],
    };
  }
  while (backup.schemaVersion < BACKUP_SCHEMA_VERSION) {
    const step = BACKUP_MIGRATIONS.find((m) => m.from === backup.schemaVersion);
    if (!step) {
      return { ok: false, errors: [{ path: 'schemaVersion', message: `Sicherungen der Version ${backup.schemaVersion} werden nicht unterstützt.` }] };
    }
    backup = step.migrate(backup);
  }

  const errors: ValidationIssue[] = [];
  for (const name of STORE_NAMES) {
    const records = backup.stores[name] ?? [];
    const maxVersion = SCHEMA_VERSIONS[STORE_ENTITY[name]];
    const seen = new Set<string>();
    records.forEach((record, i) => {
      const path = `stores.${name}[${i}]`;
      const id = String(record.id);
      if (seen.has(id)) errors.push({ path: `${path}.id`, message: `${name}, Eintrag ${i + 1}: ID „${id}“ kommt mehrfach vor.` });
      seen.add(id);
      if (Number(record.schemaVersion) > maxVersion) {
        errors.push({
          path: `${path}.schemaVersion`,
          message: `${name}, Eintrag ${i + 1}: Strukturversion ${String(record.schemaVersion)} ist neuer als diese App (${maxVersion}).`,
        });
      }
      for (const field of REQUIRED_TEXT_FIELDS[name] ?? []) {
        if (typeof record[field] !== 'string' || record[field] === '') {
          errors.push({ path: `${path}.${field}`, message: `${name}, Eintrag ${i + 1}: Pflichtangabe „${field}“ fehlt.` });
        }
      }
      // Phase 8: Typen, erlaubte Werte und Laengen der Zusatzfelder (Reflexionen, Entdeckungen,
      // Einstellungen). Fehlende Felder (aeltere Sicherungen) sind erlaubt.
      errors.push(...checkBackupRecordFields(name, record, i));
    });
  }
  return errors.length ? { ok: false, errors } : { ok: true, backup };
}

/**
 * Stellt eine Sicherung vollstaendig wieder her (ersetzt alle lokalen Daten).
 * Alles geschieht in einer Transaktion: bei einem Fehler bleibt der alte Stand erhalten.
 */
export async function importAll(db: EigenwaertsDatabase, input: unknown): Promise<BackupImportResult> {
  const checked = validateBackup(input);
  if (!checked.ok) return checked;
  const { backup } = checked;

  const tx = db.transaction(STORE_NAMES, 'readwrite');
  const done = tx.done;
  done.catch(() => undefined); // Fehler wird unten ausgewertet
  const counts: Partial<Record<StoreName, number>> = {};
  try {
    await Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).clear()));
    const puts: Promise<unknown>[] = [];
    for (const name of STORE_NAMES) {
      const records = backup.stores[name] ?? [];
      counts[name] = records.length;
      const store = tx.objectStore(name);
      // Auch beim Zurueckholen: Bilder ausser dem erlaubten Profilbild werden entfernt.
      for (const record of records) puts.push(store.put(sanitizeRecord(name, record) as never));
    }
    await Promise.all(puts);
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // bereits abgebrochen
    }
    const detail = error instanceof Error ? ` (${error.message})` : '';
    return { ok: false, errors: [{ path: '', message: `Die Wiederherstellung ist fehlgeschlagen, es wurde nichts geändert${detail}.` }] };
  }
  return { ok: true, counts };
}

/** Import direkt aus JSON-Text (z.B. aus einer gewaehlten Datei). */
export async function importAllFromJson(db: EigenwaertsDatabase, text: string): Promise<BackupImportResult> {
  const parsed = parseJson(text);
  return parsed.ok ? importAll(db, parsed.value) : { ok: false, errors: [parsed.error] };
}
