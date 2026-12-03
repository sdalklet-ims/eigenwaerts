// Sachlicher Fortschritt fuer „Heute“ und die Woche (Produktkonzept §16). Nutzt die Zaehlung
// und Texte aus homework/logic/progress und exams/logic/progress: nur konkrete Zahlen von
// Paketen, nie Prozent, keine Minutensummen, kein Leistungsmass. Freiwillige Pakete werden
// getrennt gezaehlt und beeinflussen den Pflicht-Abschluss nie. Dazu der dezente Hinweis
// PACKAGE_SIZE_NOTE (unterschiedlich grosse Pakete bedeuten nicht gleichen Aufwand).

import type { PackageStatus } from '../../../types';
import { examProgressText } from '../../exams/logic/progress';
import {
  ALL_REQUIRED_DONE_TEXT,
  doneOfTotalText,
  optionalText,
  remainingText,
  weekRequiredText,
  type ProgressCounts,
  type WeekProgress,
} from '../../homework/logic';
import type { DayPackageItem } from './dayView';
import { PACKAGE_SIZE_NOTE } from './texts';

export type ProgressLineKind = 'pflicht' | 'fach' | 'freiwillig' | 'lernen' | 'woche';

export interface ProgressLine {
  kind: ProgressLineKind;
  text: string;
  /** Symbol neben dem Text (nie nur Farbe): ✓ wenn alles der Zeile geschafft ist, sonst ○. */
  symbol: '✓' | '○';
  /** Fachname bei kind 'fach'. */
  subject?: string;
}

export interface DayProgress {
  /** Pflicht-Hausaufgabenpakete des Tages. */
  required: ProgressCounts;
  /** Freiwillige Hausaufgabenpakete des Tages. */
  optional: ProgressCounts;
  /** Lernpakete des Tages. */
  learning: ProgressCounts;
  bySubject: Array<{ subject: string; required: ProgressCounts }>;
  lines: ProgressLine[];
  /** Dezenter Hinweis fuer die UI. */
  note: string;
}

function emptyCounts(): ProgressCounts {
  return { total: 0, geschafft: 0, angefangen: 0, offen: 0 };
}

function add(c: ProgressCounts, status: PackageStatus): void {
  c.total++;
  c[status]++;
}

const symbolOf = (c: ProgressCounts): '✓' | '○' => (c.total > 0 && c.geschafft === c.total ? '✓' : '○');

/** Fortschritt der Pakete, die an diesem Tag eingeplant sind. Ohne Pakete: keine Zeilen. */
export function computeDayProgress(packages: readonly Pick<DayPackageItem, 'category' | 'required' | 'status' | 'subjectName'>[]): DayProgress {
  const required = emptyCounts();
  const optional = emptyCounts();
  const learning = emptyCounts();
  const subjects = new Map<string, ProgressCounts>();
  for (const p of packages) {
    if (p.category === 'lernpaket') add(learning, p.status);
    else if (p.required) {
      add(required, p.status);
      const s = subjects.get(p.subjectName) ?? emptyCounts();
      add(s, p.status);
      subjects.set(p.subjectName, s);
    } else add(optional, p.status);
  }
  const bySubject = [...subjects.entries()]
    .map(([subject, counts]) => ({ subject, required: counts }))
    .sort((a, b) => a.subject.localeCompare(b.subject, 'de'));
  const lines: ProgressLine[] = [];
  for (const s of bySubject) {
    const text = doneOfTotalText(s.subject, s.required);
    if (text) lines.push({ kind: 'fach', text, symbol: symbolOf(s.required), subject: s.subject });
  }
  const opt = optionalText(optional);
  if (opt) lines.push({ kind: 'freiwillig', text: opt, symbol: symbolOf(optional) });
  const learn = examProgressText(learning);
  if (learn) lines.push({ kind: 'lernen', text: learn, symbol: symbolOf(learning) });
  return { required, optional, learning, bySubject, lines, note: PACKAGE_SIZE_NOTE };
}

/**
 * Wochenzeilen aus computeWeekProgress: Pflicht-Satz („Alle Pflichtaufgaben dieser Woche
 * bearbeitet“ / „Noch 2 Pflichtaufgaben offen“), je Fach „Noch 2 Deutschpakete offen“ bzw.
 * „Alle 3 Mathepakete geschafft“, freiwillige Pakete getrennt. Keine Daten → keine Zeilen.
 */
export function weekProgressLines(progress: WeekProgress): ProgressLine[] {
  const lines: ProgressLine[] = [];
  const week = weekRequiredText(progress);
  if (week) lines.push({ kind: 'woche', text: week, symbol: week === ALL_REQUIRED_DONE_TEXT ? '✓' : '○' });
  for (const s of progress.bySubject) {
    const text = remainingText(s.subject, s.required);
    if (text) lines.push({ kind: 'fach', text, symbol: symbolOf(s.required), subject: s.subject });
  }
  const opt = optionalText(progress.optional);
  if (opt) lines.push({ kind: 'freiwillig', text: opt, symbol: symbolOf(progress.optional) });
  return lines;
}
