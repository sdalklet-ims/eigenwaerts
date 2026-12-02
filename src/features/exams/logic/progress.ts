// Sachlicher Fortschritt der Lernpakete einer Klassenarbeit: nur Zahlen von Paketen,
// kein Prozent, keine Minutensummen, keine Wertung (gleiches Prinzip wie homework/progress).

import type { ExamLearningPackage, Id } from '../../../types';
import type { ProgressCounts } from '../../homework/logic';

export function examProgressCounts(packages: readonly Pick<ExamLearningPackage, 'status' | 'examId'>[], examId?: Id): ProgressCounts {
  const counts: ProgressCounts = { total: 0, geschafft: 0, angefangen: 0, offen: 0 };
  for (const p of packages) {
    if (examId !== undefined && p.examId !== examId) continue;
    counts.total++;
    counts[p.status]++;
  }
  return counts;
}

/** „2 von 3 Lernpaketen geschafft“ – null ohne Pakete (keine Daten, keine Aussage). */
export function examProgressText(counts: ProgressCounts): string | null {
  if (counts.total === 0) return null;
  return `${counts.geschafft} von ${counts.total} ${counts.total === 1 ? 'Lernpaket' : 'Lernpaketen'} geschafft`;
}
