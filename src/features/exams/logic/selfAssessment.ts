// Freiwillige Selbsteinschaetzung nach einer Lerneinheit (rein). Kein Test, keine Note.
// Ueberspringen speichert nichts. Bei 😕/😐 gibt es nur ein ANGEBOT, noch eine Lerneinheit
// einzuplanen – es wird nie automatisch ein Paket angelegt oder eingeplant.

import type { ExamLearningPackage, ExamSelfAssessment, IsoDateTime, Rating } from '../../../types';
import { SMILEYS, isRating, ratingToSmiley, type SmileyId } from '../../profile/logic/rating';

export const SELF_ASSESSMENT_QUESTION = 'Wie sicher fühlst du dich jetzt?';
export const SELF_ASSESSMENT_HINT = 'Das ist deine eigene Einschätzung, kein Test.';
export const SELF_ASSESSMENT_SKIP = 'Überspringen';

export const SELF_ASSESSMENT_LABELS: Readonly<Record<SmileyId, string>> = {
  'nicht-so': 'Muss ich noch üben',
  okay: 'Kann ich teilweise',
  sehr: 'Kann ich schon gut',
};

export interface SelfAssessmentOption {
  smiley: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

/** 😕 = 1 „Muss ich noch üben“, 😐 = 3 „Kann ich teilweise“, 😊 = 5 „Kann ich schon gut“. */
export const SELF_ASSESSMENT_OPTIONS: readonly SelfAssessmentOption[] = SMILEYS.map((s) => ({
  smiley: s.id,
  emoji: s.emoji,
  value: s.value,
  label: SELF_ASSESSMENT_LABELS[s.id],
}));

/** Haengt eine Antwort an; null (uebersprungen) laesst das Paket unveraendert. */
export function addSelfAssessment(pkg: ExamLearningPackage, value: Rating | null, now: IsoDateTime): ExamLearningPackage {
  if (value === null || !isRating(value)) return pkg;
  const entry: ExamSelfAssessment = { value, at: now };
  return { ...pkg, selfAssessments: [...(pkg.selfAssessments ?? []), entry], updatedAt: now };
}

export function latestSelfAssessment(pkg: Pick<ExamLearningPackage, 'selfAssessments'>): ExamSelfAssessment | null {
  const list = pkg.selfAssessments ?? [];
  return list.length ? [...list].sort((a, b) => a.at.localeCompare(b.at))[list.length - 1] ?? null : null;
}

/** Beschriftung einer gespeicherten Antwort (2 → 😕, 4 → 😊). */
export function selfAssessmentLabel(value: Rating): { emoji: string; label: string } | null {
  const s = ratingToSmiley(value);
  return s ? { emoji: s.emoji, label: SELF_ASSESSMENT_LABELS[s.id] } : null;
}

export interface FollowUpOffer {
  text: string;
  accept: string;
  decline: string;
}

export const FOLLOW_UP_OFFER: FollowUpOffer = {
  text: 'Möchtest du noch eine Lerneinheit einplanen?',
  accept: 'Ja, gern',
  decline: 'Nein, danke',
};

/** Nur ein Angebot bei 😕/😐 (Wert ≤ 3); bei 😊 oder Ueberspringen nichts. Legt nie etwas an. */
export function followUpOffer(value: Rating | null): FollowUpOffer | null {
  if (value === null || !isRating(value)) return null;
  return value <= 3 ? FOLLOW_UP_OFFER : null;
}
