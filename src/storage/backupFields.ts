// Inhaltliche Pruefung der Reflexions-, Entdeckungs- und Einstellungsfelder beim Zurueckholen
// einer Datensicherung (Phase 8). Ergaenzt die Grundpruefung in backup.ts (id, Versionen,
// Indexfelder) um Typen, erlaubte Werte und Laengen der in Phase 5–7 additiv
// hinzugekommenen Felder.
//
// Regeln:
// - Alle Zusatzfelder sind optional: aeltere Datensaetze ohne diese Felder bleiben gueltig.
// - Unbekannte Felder werden NICHT abgelehnt (vorwaertsvertraeglich, z.B. Hilfsfelder).
// - Die Wertelisten spiegeln die Typen in src/types/reflection.ts und personal.ts. Ein
//   Unit-Test (tests/storage/backupFields.test.ts) prueft, dass sie mit den Listen der
//   Fach-Logik uebereinstimmen – so koennen sie nicht unbemerkt auseinanderlaufen.
// - Die Speicherschicht importiert bewusst nichts aus src/features (keine Zyklen).

import type { ErrorObject, ValidateFunction } from 'ajv';
import { getAjv, type ValidationIssue } from '../utils/validation';
import type { StoreName } from './schema';

export const BACKUP_TEXT_MAX = 200;
export const BACKUP_WORKED_MINUTES_MAX = 600;

export const BACKUP_ENUMS = {
  dailyDifficulty: ['leicht', 'mittel', 'schwierig'],
  dailyPlanWorked: ['nicht-so-gut', 'teilweise', 'gut'],
  dailyHelpNeeded: ['viel', 'etwas', 'keine'],
  dailyHelped: [
    'pause',
    'mama-papa',
    'ruhe',
    'mein-plan',
    'kleine-aufgaben',
    'bewegung',
    'nachfragen',
    'selbst-ausprobieren',
    'etwas-anderes',
    'weiss-nicht',
  ],
  dailyLocation: ['hort', 'zuhause', 'beides', 'weiss-nicht'],
  dailyTomorrow: ['frueher-anfangen', 'mehr-pausen', 'kleinere-pakete', 'ruhiger-ort', 'frueher-fragen', 'genauso', 'etwas-anderes', 'weiss-nicht'],
  weeklyNextWeek: ['besser-verteilen', 'mehr-im-hort', 'mehr-zeit-einplanen', 'kleinere-pakete', 'mehr-freie-zeit', 'genauso', 'weiss-nicht'],
  threeStep: ['ja', 'teilweise', 'nein'],
  examHelped: ['lernplan', 'kleine-pakete', 'wiederholen', 'gemeinsam', 'uebungsaufgaben', 'pausen', 'anderes'],
  examNextTime: ['frueher-anfangen', 'oefter-kurz', 'mehr-alleine', 'mehr-nachfragen', 'genauso', 'weiss-nicht'],
  insightStatus: ['vorgeschlagen', 'bestaetigt', 'geaendert', 'abgelehnt'],
  insightSourceType: ['dailyReflection', 'examReflection', 'weeklyReflection', 'selbst'],
  packageRefType: ['assignmentPackage', 'examLearningPackage'],
} as const;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [{ type: 'null' }, schema] });
const rating = nullable({ type: 'integer', minimum: 1, maximum: 5 });
const oneOf = (values: readonly string[]) => nullable({ type: 'string', enum: [...values] });
const listOf = (values: readonly string[]) => ({ type: 'array', uniqueItems: true, items: { type: 'string', enum: [...values] } });
const shortText = nullable({ type: 'string', maxLength: BACKUP_TEXT_MAX });
const anyText = nullable({ type: 'string' });
const isoDate = nullable({ type: 'string', format: 'date' });
const isoDateTime = nullable({ type: 'string', format: 'date-time' });

const dailyReflection = {
  type: 'object',
  properties: {
    date: { type: 'string', format: 'date' },
    mood: rating,
    wentWell: anyText,
    wasHard: anyText,
    helpedMe: anyText,
    packageIds: { type: 'array', items: { type: 'string' } },
    satisfaction: rating,
    difficulty: oneOf(BACKUP_ENUMS.dailyDifficulty),
    planWorked: oneOf(BACKUP_ENUMS.dailyPlanWorked),
    helpNeeded: oneOf(BACKUP_ENUMS.dailyHelpNeeded),
    helpedOptions: listOf(BACKUP_ENUMS.dailyHelped),
    helpedOtherText: shortText,
    location: oneOf(BACKUP_ENUMS.dailyLocation),
    workedMinutes: nullable({ type: 'integer', minimum: 0, maximum: BACKUP_WORKED_MINUTES_MAX }),
    packageMinutes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['ref'],
        properties: {
          ref: {
            type: 'object',
            required: ['type', 'id'],
            properties: { type: { type: 'string', enum: [...BACKUP_ENUMS.packageRefType] }, id: { type: 'string', minLength: 1 } },
          },
          minutes: nullable({ type: 'integer', minimum: 0, maximum: BACKUP_WORKED_MINUTES_MAX }),
        },
      },
    },
    tomorrowDifferent: oneOf(BACKUP_ENUMS.dailyTomorrow),
    tomorrowOtherText: shortText,
  },
};

const weeklyReflection = {
  type: 'object',
  properties: {
    weekId: { type: 'string', pattern: '^\\d{4}-KW\\d{2}$' },
    mood: rating,
    proudOf: anyText,
    wasHard: anyText,
    nextWeekIdea: anyText,
    satisfaction: rating,
    freeTime: rating,
    splitting: rating,
    nextWeekOptions: listOf(BACKUP_ENUMS.weeklyNextWeek),
    nextWeekOwn: shortText,
    showInPlanning: nullable({ type: 'boolean' }),
  },
};

const examReflection = {
  type: 'object',
  properties: {
    feltPrepared: rating,
    whatHelped: anyText,
    nextTime: anyText,
    practicedCameUp: oneOf(BACKUP_ENUMS.threeStep),
    planHelped: oneOf(BACKUP_ENUMS.threeStep),
    feltDuring: rating,
    helpedOptions: listOf(BACKUP_ENUMS.examHelped),
    helpedOtherText: shortText,
    nextTimeChoice: oneOf(BACKUP_ENUMS.examNextTime),
  },
};

const insight = {
  type: 'object',
  required: ['text', 'status', 'sources'],
  properties: {
    text: { type: 'string', minLength: 1, maxLength: BACKUP_TEXT_MAX },
    ruleId: anyText,
    status: { type: 'string', enum: [...BACKUP_ENUMS.insightStatus] },
    decidedAt: isoDateTime,
    sources: {
      type: 'array',
      items: {
        type: 'object',
        required: ['type'],
        properties: { type: { type: 'string', enum: [...BACKUP_ENUMS.insightSourceType] }, id: { type: 'string' } },
      },
    },
  },
};

const settings = {
  type: 'object',
  properties: {
    accentColor: nullable({ type: 'string', maxLength: 40 }),
    onboardingDraft: nullable({ type: 'object' }),
    dailyReflectionDismissedOn: isoDate,
    learningCheckInPostponedOn: isoDate,
    lastIndexCheckAt: isoDateTime,
    lastBackupAt: isoDateTime,
    reducedMotion: { type: 'boolean' },
    insightRuleMemos: {
      type: 'array',
      items: {
        type: 'object',
        required: ['ruleId', 'lastSuggestedAt'],
        properties: {
          ruleId: { type: 'string', minLength: 1, maxLength: 60 },
          lastSuggestedAt: { type: 'string', format: 'date-time' },
          closedAt: isoDateTime,
        },
      },
    },
  },
};

/** Inhaltliche Schemata je Datenbereich (nur Bereiche mit Zusatzfeldern). */
export const BACKUP_FIELD_SCHEMAS: Partial<Record<StoreName, object>> = {
  dailyReflections: dailyReflection,
  weeklyReflections: weeklyReflection,
  examReflections: examReflection,
  insights: insight,
  settings,
};

const FIELD_LABELS: Record<string, string> = {
  mood: 'Stimmung',
  satisfaction: 'Zufriedenheit',
  difficulty: 'Schwierigkeit',
  planWorked: 'Plan geklappt',
  helpNeeded: 'Hilfe gebraucht',
  helpedOptions: 'Was geholfen hat',
  helpedOtherText: 'Eigener Text',
  location: 'Lernort',
  workedMinutes: 'Arbeitszeit',
  packageMinutes: 'Minuten je Paket',
  tomorrowDifferent: 'Morgen anders',
  tomorrowOtherText: 'Eigener Text',
  freeTime: 'Freie Zeit',
  splitting: 'Aufteilen',
  nextWeekOptions: 'Nächste Woche',
  nextWeekOwn: 'Eigene Idee',
  showInPlanning: 'Bei der Planung zeigen',
  text: 'Text',
  status: 'Stand',
  sources: 'Quellen',
  insightRuleMemos: 'Merkzettel',
};

let compiled: Partial<Record<StoreName, ValidateFunction>> | null = null;
function validators(): Partial<Record<StoreName, ValidateFunction>> {
  if (!compiled) {
    const ajv = getAjv();
    compiled = Object.fromEntries(Object.entries(BACKUP_FIELD_SCHEMAS).map(([store, schema]) => [store, ajv.compile(schema)]));
  }
  return compiled;
}

function describe(error: ErrorObject): string {
  const field = error.instancePath.split('/').filter(Boolean)[0] ?? String(error.params.missingProperty ?? '');
  const label = FIELD_LABELS[field] ? `„${FIELD_LABELS[field]}“` : `„${field}“`;
  if (error.keyword === 'maxLength') return `${label} ist zu lang (höchstens ${String(error.params.limit)} Zeichen).`;
  if (error.keyword === 'required') return `Pflichtangabe „${String(error.params.missingProperty)}“ fehlt.`;
  return `${label} hat einen Wert, den diese App nicht kennt.`;
}

/**
 * Prueft die Zusatzfelder eines Datensatzes. Liefert hoechstens eine Meldung je Feld
 * (sonst wuerden anyOf-Folgefehler die Liste aufblaehen).
 */
export function checkBackupRecordFields(store: StoreName, record: unknown, index: number): ValidationIssue[] {
  const validate = validators()[store];
  if (!validate || validate(record)) return [];
  const byField = new Map<string, ValidationIssue>();
  // Die eigentliche Ursache (enum/maxLength/type) steht vor den anyOf-Sammelfehlern.
  for (const error of validate.errors ?? []) {
    if (error.keyword === 'anyOf') continue;
    const segments = error.instancePath.split('/').filter(Boolean);
    const field = segments[0] ?? String(error.params.missingProperty ?? '');
    if (byField.has(field)) continue;
    // Bei anyOf(null, X) meldet ajv zuerst „muss null sein“; die echte Ursache folgt.
    if (error.keyword === 'type' && error.params.type === 'null') continue;
    byField.set(field, {
      path: `stores.${store}[${index}]${segments.length ? '.' + segments.join('.') : ''}`,
      message: `${store}, Eintrag ${index + 1}: ${describe(error)}`,
    });
  }
  if (byField.size === 0) {
    byField.set('', { path: `stores.${store}[${index}]`, message: `${store}, Eintrag ${index + 1}: enthält Angaben, die diese App nicht kennt.` });
  }
  return [...byField.values()];
}
