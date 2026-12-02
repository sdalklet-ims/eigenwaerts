// Rueckgriff bei einer neuen Vorbereitung (rein): vorsichtige Hinweise NUR aus echten,
// eigenen Angaben der letzten Reflexion(en). Keine Daten → keine Aussage (leere Liste).
// Keine Wertung, keine Persoenlichkeitsaussage, nie automatisch etwas angelegt.

import type { Exam, ExamHelpedOption, ExamNextTimeOption, ExamReflection, Id, IsoDate } from '../../../types';
import { subjectKey } from '../../homework/logic';

export type RecallHintKind = 'naechstes-mal' | 'hat-geholfen';

export interface RecallHint {
  kind: RecallHintKind;
  text: string;
  /** Aus welcher Reflexion der Hinweis stammt. */
  examId: Id;
  examTitle: string;
  examDate: IsoDate;
}

/** Texte zur Antwort „Was möchtest du beim nächsten Mal anders machen?“ („weiß ich noch nicht“ → kein Hinweis). */
export const RECALL_NEXT_TIME_TEXTS: Readonly<Record<ExamNextTimeOption, string | null>> = {
  'frueher-anfangen': 'Letztes Mal wolltest du früher anfangen. Möchtest du das dieses Mal ausprobieren?',
  'oefter-kurz': 'Letztes Mal wolltest du öfter kurz üben. Möchtest du das dieses Mal ausprobieren?',
  'mehr-alleine': 'Letztes Mal wolltest du mehr alleine ausprobieren. Möchtest du das dieses Mal versuchen?',
  'mehr-nachfragen': 'Letztes Mal wolltest du mehr nachfragen. Möchtest du das dieses Mal ausprobieren?',
  genauso: 'Letztes Mal wolltest du dich genauso vorbereiten. Möchtest du es wieder so machen?',
  'weiss-nicht': null,
};

const HELPED_PHRASES: Readonly<Record<Exclude<ExamHelpedOption, 'anderes'>, string>> = {
  lernplan: 'dein Lernplan',
  'kleine-pakete': 'kleine Lernpakete',
  wiederholen: 'Wiederholen',
  gemeinsam: 'gemeinsam üben',
  uebungsaufgaben: 'Übungsaufgaben',
  pausen: 'Pausen',
};

function joinGerman(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1] ?? ''}`;
}

/** „Letztes Mal hast du gesagt, das hat dir geholfen: kleine Lernpakete und Wiederholen.“ */
export function helpedRecallText(r: Pick<ExamReflection, 'helpedOptions' | 'helpedOtherText'>): string | null {
  const parts: string[] = [];
  for (const id of r.helpedOptions ?? []) {
    if (id === 'anderes') {
      const other = (r.helpedOtherText ?? '').trim();
      if (other) parts.push(`„${other}“`);
    } else parts.push(HELPED_PHRASES[id]);
  }
  return parts.length ? `Letztes Mal hast du gesagt, das hat dir geholfen: ${joinGerman(parts)}.` : null;
}

export interface RecallOptions {
  /** Nur Reflexionen zu Arbeiten dieses Fachs (Schreibweise egal). */
  subject?: string;
  /** Die Arbeit, fuer die gerade vorbereitet wird, nicht mitzaehlen. */
  excludeExamId?: Id;
}

/**
 * Hoechstens ein Hinweis je Art, jeweils aus der neuesten passenden Reflexion
 * (nach Datum der Arbeit, dann Aenderungszeit). Reflexionen ohne bekannte Arbeit zaehlen nicht.
 */
export function recallHints(reflections: readonly ExamReflection[], exams: readonly Exam[], options: RecallOptions = {}): RecallHint[] {
  const examById = new Map(exams.map((e) => [e.id, e]));
  const key = options.subject !== undefined ? subjectKey(options.subject) : null;
  const candidates = reflections
    .map((r) => ({ r, exam: examById.get(r.examId) }))
    .filter((x): x is { r: ExamReflection; exam: Exam } => x.exam !== undefined)
    .filter((x) => x.exam.id !== options.excludeExamId)
    .filter((x) => key === null || subjectKey(x.exam.subject) === key)
    .sort((a, b) => b.exam.date.localeCompare(a.exam.date) || b.r.updatedAt.localeCompare(a.r.updatedAt));

  const hints: RecallHint[] = [];
  const source = (x: { exam: Exam }) => ({ examId: x.exam.id, examTitle: x.exam.title, examDate: x.exam.date });

  const withNext = candidates.find((x) => x.r.nextTimeChoice != null);
  const nextText = withNext?.r.nextTimeChoice ? RECALL_NEXT_TIME_TEXTS[withNext.r.nextTimeChoice] : null;
  if (withNext && nextText) hints.push({ kind: 'naechstes-mal', text: nextText, ...source(withNext) });

  const withHelped = candidates.find((x) => helpedRecallText(x.r) !== null);
  const helpedText = withHelped ? helpedRecallText(withHelped.r) : null;
  if (withHelped && helpedText) hints.push({ kind: 'hat-geholfen', text: helpedText, ...source(withHelped) });

  return hints;
}
