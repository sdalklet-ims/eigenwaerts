// Gemeinsame ajv-Instanz und Uebersetzung von ajv-Fehlern in verstaendliche deutsche Meldungen.

import Ajv, { type ErrorObject } from 'ajv';
import addFormats from 'ajv-formats';

export interface ValidationIssue {
  /** Lesbarer Pfad, z.B. "tasks[0].pages[1]" ("" = gesamte Datei). */
  path: string;
  /** Klartext auf Deutsch, beginnt mit einer Ortsangabe. */
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T; errors: []; warnings: ValidationIssue[] }
  | { ok: false; data: null; errors: ValidationIssue[]; warnings: ValidationIssue[] };

let shared: Ajv | null = null;

/** Eine Ajv-Instanz fuer alle Schemata (strikt, alle Fehler sammeln). */
export function getAjv(): Ajv {
  if (!shared) {
    shared = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
    addFormats(shared, ['date', 'date-time']);
  }
  return shared;
}

const FIELD_NAMES: Record<string, string> = {
  tasks: 'Aufgabe',
  exams: 'Klassenarbeit',
  announcements: 'Mitteilung',
  weeks: 'Wocheneintrag',
  stores: 'Datenbereich',
  id: 'ID',
  subject: 'Fach',
  material: 'Material',
  description: 'Beschreibung',
  pages: 'Seiten',
  exercises: 'Übungen',
  required: 'Pflicht',
  dueDate: 'Abgabedatum',
  date: 'Datum',
  time: 'Uhrzeit',
  title: 'Titel',
  topics: 'Themen',
  notes: 'Notizen',
  text: 'Text',
  weekId: 'Woche',
  startDate: 'Startdatum',
  endDate: 'Enddatum',
  revision: 'Revision',
  schemaVersion: 'Schemaversion',
  updatedAt: 'Aktualisiert am',
  createdAt: 'Erstellt am',
  exportedAt: 'Exportiert am',
  file: 'Datei',
  format: 'Format',
  dbVersion: 'Datenbankversion',
};

const FORMAT_HINTS: Record<string, string> = {
  weekId: 'muss wie „2026-KW49“ aussehen (Jahr-KW-Wochennummer)',
  date: 'muss ein Datum im Format JJJJ-MM-TT sein, z.B. „2026-11-30“',
  time: 'muss eine Uhrzeit im Format HH:MM sein, z.B. „08:15“',
  taskId: 'muss wie „2026-KW49-MA-01“ aufgebaut sein (Woche-FACHKÜRZEL-Nummer)',
  examId: 'muss wie „EX-2026-12-11-MA“ aufgebaut sein (EX-Datum-FACHKÜRZEL)',
  file: 'muss wie „weeks/2026-KW49.json“ aussehen',
};

const ONE_OF_HINTS: Record<string, string> = {
  dueDate: 'muss ein Datum (JJJJ-MM-TT) oder null sein',
  time: 'muss eine Uhrzeit (HH:MM) oder null sein (unbekannt)',
  date: 'muss ein Datum (JJJJ-MM-TT) oder null sein',
  exercises: 'muss eine Übungsnummer sein (Text oder ganze Zahl ab 1)',
  announcements: 'muss ein Text oder ein Objekt mit „id“ und „text“ sein',
};

const TYPE_NAMES: Record<string, string> = {
  string: 'Text',
  number: 'Zahl',
  integer: 'ganze Zahl',
  boolean: 'true/false',
  array: 'Liste',
  object: 'Objekt',
  null: 'null',
};

type Segment = string | number;

/** "/tasks/0/pages/1" → ['tasks', 0, 'pages', 1] */
export function pointerToSegments(pointer: string): Segment[] {
  if (!pointer) return [];
  return pointer
    .slice(1)
    .split('/')
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))
    .map((s) => (/^\d+$/.test(s) ? Number(s) : s));
}

export function segmentsToPath(segments: Segment[]): string {
  return segments.reduce<string>((acc, s) => (typeof s === 'number' ? `${acc}[${s}]` : acc ? `${acc}.${s}` : s), '');
}

function lookup(data: unknown, segments: Segment[]): unknown {
  let cur: unknown = data;
  for (const s of segments) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[s];
  }
  return cur;
}

/** Ortsangabe in Klartext, z.B. "Aufgabe 1 (2026-KW49-MA-01) › Seiten › Eintrag 2". */
export function describeLocation(segments: Segment[], data: unknown): string {
  if (segments.length === 0) return 'Datei';
  const parts: string[] = [];
  segments.forEach((s, i) => {
    if (typeof s === 'number') {
      const parent = segments[i - 1];
      const container = typeof parent === 'string' ? FIELD_NAMES[parent] : undefined;
      const prev = parts.length - 1;
      if (container && prev >= 0 && parts[prev] === container) {
        const item = lookup(data, segments.slice(0, i + 1));
        const id = item && typeof item === 'object' ? (item as { id?: unknown }).id : undefined;
        parts[prev] = `${container} ${s + 1}${typeof id === 'string' && id ? ` (${id})` : ''}`;
      } else {
        parts.push(`Eintrag ${s + 1}`);
      }
    } else {
      parts.push(FIELD_NAMES[s] ?? s);
    }
  });
  return parts.join(' › ');
}

/** Name des Schemas/Feldes direkt vor dem Schlusswort, z.B. "#/definitions/date/pattern" → "date". */
function schemaKey(err: ErrorObject): string {
  const seg = err.schemaPath.split('/');
  return seg[seg.length - 2] ?? '';
}

function lastProperty(segments: Segment[]): string {
  for (let i = segments.length - 1; i >= 0; i--) {
    const s = segments[i];
    if (typeof s === 'string') return s;
  }
  return '';
}

function quoteField(name: string): string {
  const german = FIELD_NAMES[name];
  return german ? `„${german}“ (${name})` : `„${name}“`;
}

function keywordText(err: ErrorObject, segments: Segment[]): string {
  const p = err.params as Record<string, unknown>;
  switch (err.keyword) {
    case 'required':
      return `Pflichtangabe ${quoteField(String(p.missingProperty))} fehlt.`;
    case 'additionalProperties':
      return `Unbekanntes Feld „${String(p.additionalProperty)}“ ist nicht erlaubt.`;
    case 'type': {
      const types = String(p.type)
        .split(',')
        .map((t) => TYPE_NAMES[t] ?? t);
      return `Falscher Typ: erwartet ${types.join(' oder ')}.`;
    }
    case 'const':
      return `muss genau ${JSON.stringify(p.allowedValue)} sein.`;
    case 'enum':
      return `muss einer dieser Werte sein: ${(p.allowedValues as unknown[]).map((v) => JSON.stringify(v)).join(', ')}.`;
    case 'pattern': {
      const hint = FORMAT_HINTS[schemaKey(err)] ?? FORMAT_HINTS[lastProperty(segments)];
      return hint ? `${hint}.` : 'hat nicht das erwartete Format.';
    }
    case 'format':
      return p.format === 'date'
        ? 'ist kein gültiges Kalenderdatum (JJJJ-MM-TT).'
        : p.format === 'date-time'
          ? 'muss ein Zeitstempel wie „2026-11-30T15:00:00Z“ sein.'
          : `hat nicht das Format ${String(p.format)}.`;
    case 'minimum':
      return `muss mindestens ${String(p.limit)} sein.`;
    case 'maximum':
      return `darf höchstens ${String(p.limit)} sein.`;
    case 'minLength':
      return p.limit === 1 ? 'darf nicht leer sein.' : `muss mindestens ${String(p.limit)} Zeichen lang sein.`;
    case 'maxLength':
      return `darf höchstens ${String(p.limit)} Zeichen lang sein.`;
    case 'minItems':
      return `braucht mindestens ${String(p.limit)} Einträge.`;
    case 'maxItems':
      return `darf höchstens ${String(p.limit)} Einträge haben.`;
    case 'uniqueItems':
      return `enthält doppelte Einträge (Eintrag ${Math.min(Number(p.i), Number(p.j)) + 1} und ${Math.max(Number(p.i), Number(p.j)) + 1}).`;
    case 'oneOf': {
      return `${ONE_OF_HINTS[lastProperty(segments)] ?? 'hat keinen erlaubten Wert'}.`;
    }
    default:
      return err.message ?? 'ist ungültig.';
  }
}

/** Uebersetzt ajv-Fehler; Unterfehler von oneOf werden zu einer Meldung zusammengefasst. */
export function translateAjvErrors(errors: readonly ErrorObject[] | null | undefined, data: unknown): ValidationIssue[] {
  if (!errors) return [];
  // Alle Fehler an oder unterhalb einer oneOf-Stelle stammen aus deren Alternativen:
  // sie werden durch eine einzige, verstaendliche oneOf-Meldung ersetzt.
  const oneOfPaths = errors.filter((e) => e.keyword === 'oneOf').map((e) => e.instancePath);
  const relevant = errors.filter((e) =>
    e.keyword === 'oneOf'
      ? !oneOfPaths.some((p) => e.instancePath.startsWith(p + '/'))
      : !oneOfPaths.some((p) => e.instancePath === p || e.instancePath.startsWith(p + '/')),
  );
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];
  for (const err of relevant) {
    const segments = pointerToSegments(err.instancePath);
    const issue = {
      path: segmentsToPath(segments),
      message: `${describeLocation(segments, data)}: ${keywordText(err, segments)}`,
    };
    const key = `${issue.path}|${issue.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      issues.push(issue);
    }
  }
  return issues;
}

/** Baut eine Meldung fuer eigene (semantische) Pruefungen. */
export function issueAt(segments: Segment[], data: unknown, text: string): ValidationIssue {
  return { path: segmentsToPath(segments), message: `${describeLocation(segments, data)}: ${text}` };
}

/** JSON-Text sicher parsen – nie eine Exception. */
export function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: ValidationIssue } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (e) {
    const detail = e instanceof Error ? ` (${e.message})` : '';
    return { ok: false, error: { path: '', message: `Datei: Der Inhalt ist kein gültiges JSON${detail}.` } };
  }
}
