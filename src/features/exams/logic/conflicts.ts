// Anzeigetexte fuer Konflikte zu Klassenarbeiten (rein). Freundlich, sachlich: was hat sich
// geaendert (Datum/Uhrzeit/Themen …)? Entschieden wird ueber das bestehende Muster
// resolveImportConflict/resolveConflictWithPackages; Lernpakete und Planung bleiben immer.

import type { Exam, Id, ImportConflict, ImportConflictStatus, TimeOfDay } from '../../../types';
import type { ConflictDecision } from '../../../storage';
import { subjectKey } from '../../homework/logic';
import { formatExamDate } from './dates';

export type ExamConflict = Extract<ImportConflict, { kind: 'pruefung-geaendert' | 'pruefung-entfernt' }>;

export function isExamConflict(c: ImportConflict): c is ExamConflict {
  return c.kind === 'pruefung-geaendert' || c.kind === 'pruefung-entfernt';
}

export interface ExamConflictChange {
  field: string;
  text: string;
}

export interface ExamConflictView {
  id: Id;
  examId: Id;
  kind: ExamConflict['kind'];
  status: ImportConflictStatus;
  title: string;
  heading: string;
  changes: ExamConflictChange[];
  /** Hinweis zu eigenen Ergaenzungen (z. B. selbst eingetragene Uhrzeit), sonst null. */
  localNote: string | null;
  /** Hinweis, dass Lernpakete/Planung bleiben (null ohne Pakete). */
  packageNote: string | null;
  options: { decision: ConflictDecision; label: string }[];
}

export const EXAM_CONFLICT_TEXTS = {
  changedHeading: (title: string) => `Bei der Arbeit „${title}“ hat sich im Wochenplan etwas geändert.`,
  removedHeading: (title: string) => `Die Arbeit „${title}“ steht nicht mehr im Wochenplan.`,
  takeChanged: 'Neue Angaben übernehmen',
  keepChanged: 'Alles so lassen',
  takeRemoved: 'Arbeit ausblenden',
  keepRemoved: 'Arbeit behalten',
  packagesStay: 'Deine Lernpakete und deine Planung bleiben, wie sie sind.',
  unknown: 'keine Angabe',
} as const;

function timeText(t: TimeOfDay | null): string {
  return t ? `${t} Uhr` : EXAM_CONFLICT_TEXTS.unknown;
}

function list(items: readonly string[]): string {
  return items.length ? items.join(', ') : EXAM_CONFLICT_TEXTS.unknown;
}

function noteText(n: string | null): string {
  const t = (n ?? '').trim();
  return t === '' ? EXAM_CONFLICT_TEXTS.unknown : `„${t}“`;
}

/** Ein Satz je geaendertem Feld. */
export function describeExamChanges(current: Exam, incoming: Exam, fields: readonly string[]): ExamConflictChange[] {
  const changes: ExamConflictChange[] = [];
  for (const field of fields) {
    switch (field) {
      case 'date':
        changes.push({ field, text: `Neues Datum: ${formatExamDate(incoming.date)} (vorher ${formatExamDate(current.date)})` });
        break;
      case 'time':
        changes.push({
          field,
          text: incoming.time
            ? `Neue Uhrzeit: ${timeText(incoming.time)} (vorher ${timeText(current.time)})`
            : `Die Uhrzeit steht nicht mehr im Plan (vorher ${timeText(current.time)})`,
        });
        break;
      case 'topics': {
        const before = new Set(current.topics.map(subjectKey));
        const after = new Set(incoming.topics.map(subjectKey));
        const added = incoming.topics.filter((t) => !before.has(subjectKey(t)));
        const removed = current.topics.filter((t) => !after.has(subjectKey(t)));
        if (added.length) changes.push({ field, text: `Neue Themen: ${list(added)}` });
        if (removed.length) changes.push({ field, text: `Nicht mehr dabei: ${list(removed)}` });
        if (!added.length && !removed.length) changes.push({ field, text: `Themen jetzt: ${list(incoming.topics)}` });
        break;
      }
      case 'title':
        changes.push({ field, text: `Neuer Name: „${incoming.title}“ (vorher „${current.title}“)` });
        break;
      case 'subject':
        changes.push({ field, text: `Neues Fach: ${incoming.subject} (vorher ${current.subject})` });
        break;
      case 'notes':
        changes.push({ field, text: `Neuer Hinweis: ${noteText(incoming.notes)} (vorher ${noteText(current.notes)})` });
        break;
      default:
        break;
    }
  }
  return changes;
}

/** Anzeige eines Konflikts; packageCount = Lernpakete der Arbeit (fuer den beruhigenden Hinweis). */
export function examConflictView(conflict: ExamConflict, packageCount: number = conflict.affectedPackageIds.length): ExamConflictView {
  const current = conflict.current;
  const changed = conflict.kind === 'pruefung-geaendert';
  let localNote: string | null = null;
  const ownTime = current.local?.time ?? null;
  if (changed && ownTime && conflict.changedFields.includes('time') && conflict.incoming.time) {
    localNote = `Du hattest selbst ${ownTime} Uhr eingetragen. Wenn du übernimmst, gilt die Uhrzeit aus dem Plan; deine Angabe bleibt gespeichert.`;
  } else if (current.local && ((current.local.topics.length ?? 0) > 0 || current.local.notes)) {
    localNote = 'Deine eigenen Ergänzungen bleiben erhalten.';
  }
  return {
    id: conflict.id,
    examId: conflict.targetId,
    kind: conflict.kind,
    status: conflict.status,
    title: current.title,
    heading: changed ? EXAM_CONFLICT_TEXTS.changedHeading(current.title) : EXAM_CONFLICT_TEXTS.removedHeading(current.title),
    changes: changed ? describeExamChanges(current, conflict.incoming, conflict.changedFields) : [],
    localNote,
    packageNote: packageCount > 0 ? EXAM_CONFLICT_TEXTS.packagesStay : null,
    options: changed
      ? [
          { decision: 'uebernehmen', label: EXAM_CONFLICT_TEXTS.takeChanged },
          { decision: 'beibehalten', label: EXAM_CONFLICT_TEXTS.keepChanged },
        ]
      : [
          { decision: 'uebernehmen', label: EXAM_CONFLICT_TEXTS.takeRemoved },
          { decision: 'beibehalten', label: EXAM_CONFLICT_TEXTS.keepRemoved },
        ],
  };
}
