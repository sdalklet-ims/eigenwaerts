// Alle kindgerichteten Texte des Wochenbuchs (Produktkonzept §18–§21): Wochenrückblick,
// Wochenreflexion, Wochenbuch, „Meine Entdeckungen“ und langfristige Entwicklung.
// Kurz, freundlich, sachlich, nie wertend. Keine Prozent, keine Ranglisten, kein „beste
// Woche“, kein „besser/schlechter“ bei Selbsteinschaetzungen. Die UI zeigt diese
// Konstanten unveraendert (ein Test prueft sie auf verbotene Woerter).

import type { IsoDate, Rating, WeekId, WeeklyNextWeekOption } from '../../../types';
import { mondayOfWeek, parseIsoDate, addDays } from '../../../utils/dates';
import { SMILEYS, type SmileyId } from '../../profile/logic/rating';

// ------------------------------------------------------------------ Formate

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'] as const;

/** „45 Min“, „1 Std“, „1 Std 30 Min“. */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} Min`;
  return r === 0 ? `${h} Std` : `${h} Std ${r} Min`;
}

/** „30. Nov“ – leer bei ungueltigem Datum. */
export function formatShortDate(date: IsoDate): string {
  const d = parseIsoDate(date);
  return d ? `${d.getUTCDate()}. ${MONTHS_SHORT[d.getUTCMonth()] ?? ''}` : '';
}

/** „KW 49“ – leer bei ungueltiger WeekId. */
export function weekNumberText(weekId: WeekId): string {
  const m = /^\d{4}-KW(\d{2})$/.exec(weekId);
  return m ? `KW ${Number(m[1])}` : '';
}

/** „KW 49 · 30. Nov – 6. Dez“ – leer bei ungueltiger WeekId. */
export function weekTitle(weekId: WeekId): string {
  const monday = mondayOfWeek(weekId);
  const sunday = monday ? addDays(monday, 6) : null;
  if (!monday || !sunday) return '';
  return `${weekNumberText(weekId)} · ${formatShortDate(monday)} – ${formatShortDate(sunday)}`;
}

// ------------------------------------------------------------------ Wochenreflexion (§18)

export const WEEKLY_REFLECTION_TEXTS = {
  intro: 'Magst du auf deine Woche zurückschauen? Du kannst jede Frage überspringen.',
  skip: 'Überspringen',
  next: 'Weiter',
  later: 'Später weitermachen',
  done: 'Danke fürs Zurückschauen!',
  allSkipped: 'Du hast alles übersprungen. Das ist in Ordnung.',
  ownPlaceholder: 'Eigene Idee (freiwillig)',
  showInPlanning: 'Beim nächsten Wochenplanen wieder zeigen',
  manual: 'Auf die Woche zurückschauen',
  edit: 'Wochenrückblick ergänzen',
} as const;

export interface WeeklySmileyOption {
  id: SmileyId;
  emoji: string;
  value: Rating;
  label: string;
}

export interface WeeklyChoiceOption<T extends string> {
  id: T;
  label: string;
}

function smileyOptions(labels: Readonly<Record<SmileyId, string>>): WeeklySmileyOption[] {
  return SMILEYS.map((s) => ({ id: s.id, emoji: s.emoji, value: s.value, label: labels[s.id] }));
}

export const NEXT_WEEK_OPTION_LABELS: Readonly<Record<WeeklyNextWeekOption, string>> = {
  'besser-verteilen': 'Meine Aufgaben besser verteilen',
  'mehr-im-hort': 'Mehr Aufgaben im Hort machen',
  'mehr-zeit-einplanen': 'Mehr Zeit für einzelne Aufgaben einplanen',
  'kleinere-pakete': 'Kleinere Aufgabenpakete machen',
  'mehr-freie-zeit': 'Mehr freie Zeit lassen',
  genauso: 'Alles ungefähr genauso machen',
  'weiss-nicht': 'Das weiß ich noch nicht',
};

export const WEEKLY_REFLECTION_QUESTIONS = {
  satisfaction: {
    id: 'satisfaction',
    text: 'Wie zufrieden bist du mit deinem Wochenplan?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Nicht so', okay: 'Es ging', sehr: 'Zufrieden' }),
  },
  freeTime: {
    id: 'freeTime',
    text: 'Hattest du genug Zeit zum Spielen und Ausruhen?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Eher nicht', okay: 'Ein bisschen', sehr: 'Ja, genug' }),
  },
  splitting: {
    id: 'splitting',
    text: 'Wie hat das Aufteilen deiner Aufgaben funktioniert?',
    type: 'smiley',
    options: smileyOptions({ 'nicht-so': 'Nicht so gut', okay: 'Teilweise', sehr: 'Gut' }),
  },
  nextWeek: {
    id: 'nextWeek',
    text: 'Was möchtest du nächste Woche anders machen?',
    hint: 'Du kannst mehreres auswählen oder eine eigene Idee aufschreiben.',
    type: 'mehrfach',
    options: (Object.keys(NEXT_WEEK_OPTION_LABELS) as WeeklyNextWeekOption[]).map((id) => ({
      id,
      label: NEXT_WEEK_OPTION_LABELS[id],
    })) satisfies WeeklyChoiceOption<WeeklyNextWeekOption>[],
    otherPlaceholder: 'Eigene Idee (freiwillig)',
  },
} as const;

export const WEEKLY_REFLECTION_MESSAGES = {
  invalid: 'Diese Antwort gibt es hier nicht.',
  week: 'Diese Woche passt nicht.',
  future: 'Zurückschauen kannst du ab dem Montag dieser Woche.',
  ownTooLong: (max: number) => `Das ist ein bisschen lang (höchstens ${max} Zeichen).`,
  exclusive: '„Alles ungefähr genauso“ und „Das weiß ich noch nicht“ passen nur allein.',
  fallback: 'Bitte prüf die Antworten noch einmal.',
} as const;

// ------------------------------------------------------------------ Ideen fuer die Wochenplanung

export const PLANNING_IDEAS_TEXTS = {
  title: 'Deine Ideen aus der letzten Woche',
  hint: 'Nur zur Erinnerung. Du entscheidest, was du davon ausprobierst.',
  hide: 'Nicht mehr zeigen',
} as const;

// ------------------------------------------------------------------ Wochenrueckblick (§18)

export const REVIEW_TEXTS = {
  title: 'Wochenrückblick',
  empty: 'Für diese Woche gibt es noch keine Einträge.',
  running: 'Diese Woche läuft noch.',
  required: 'Pflichtaufgaben',
  optional: 'Freiwillig',
  bySubject: 'Nach Fach',
  byDay: 'Über die Woche',
  time: 'Geplante und angegebene Zeit',
  locations: 'Lernorte',
  plannedLocations: 'So war es geplant',
  reportedLocations: 'Das hast du angegeben',
  /** Keine Wertung der Planung. */
  timeNote: 'Oft dauert etwas anders als geplant. Das ist ganz normal.',
  packageNote: 'Pakete sind unterschiedlich groß. Die Zahlen zeigen nur, wie viele es sind.',
} as const;

/** „3 von 5 Pflichtaufgaben geschafft“ (null ohne Pflichtaufgaben). */
export function requiredDoneText(done: number, total: number): string | null {
  if (total === 0) return null;
  return total === 1 ? `${done} von 1 Pflichtaufgabe geschafft` : `${done} von ${total} Pflichtaufgaben geschafft`;
}

/** „Noch 2 Pflichtaufgaben offen“ bzw. „Alle Pflichtaufgaben geschafft“ (null ohne Pflichtaufgaben). */
export function requiredOpenText(open: number, total: number): string | null {
  if (total === 0) return null;
  if (open === 0) return 'Alle Pflichtaufgaben geschafft';
  return open === 1 ? 'Noch 1 Pflichtaufgabe offen' : `Noch ${open} Pflichtaufgaben offen`;
}

/** „1 von 2 freiwilligen Aufgaben geschafft“ (null ohne freiwillige Aufgaben). */
export function optionalDoneText(done: number, total: number): string | null {
  if (total === 0) return null;
  return `${done} von ${total} ${total === 1 ? 'freiwilligen Aufgabe' : 'freiwilligen Aufgaben'} geschafft`;
}

/** „Mathe: 2 von 3 Aufgaben geschafft“. */
export function subjectAssignmentsText(subject: string, done: number, total: number): string {
  return `${subject}: ${done} von ${total} ${total === 1 ? 'Aufgabe' : 'Aufgaben'} geschafft`;
}

/** „Mi: 2 Pakete eingeplant, 1 geschafft“ – null ohne eingeplante Pakete. */
export function dayDistributionText(label: string, planned: number, done: number): string | null {
  if (planned === 0) return null;
  return `${label}: ${planned} ${planned === 1 ? 'Paket' : 'Pakete'} eingeplant, ${done} geschafft`;
}

export function plannedTimeText(minutes: number): string {
  return `Geplant: ${formatMinutes(minutes)}`;
}

/** „An 2 Tagen angegeben: ungefähr 1 Std 10 Min“. */
export function reportedTimeText(days: number, minutes: number): string {
  return `${days === 1 ? 'An 1 Tag' : `An ${days} Tagen`} angegeben: ungefähr ${formatMinutes(minutes)}`;
}

/** „An diesen Tagen geplant: 1 Std“. */
export function plannedOnReportedDaysText(minutes: number): string {
  return `An diesen Tagen geplant: ${formatMinutes(minutes)}`;
}

/** „Eingeplant im Hort: 3 Pakete“ / „Eingeplant zu Hause: 1 Paket“. */
export function plannedLocationText(location: 'hort' | 'zuhause', count: number): string {
  const where = location === 'hort' ? 'im Hort' : 'zu Hause';
  return `Eingeplant ${where}: ${count} ${count === 1 ? 'Paket' : 'Pakete'}`;
}

/** „Im Hort gelernt: 2 Tage“ usw. (nur angegebene Lernorte). */
export function reportedLocationText(location: 'hort' | 'zuhause' | 'beides' | 'weiss-nicht', days: number): string {
  const n = `${days} ${days === 1 ? 'Tag' : 'Tage'}`;
  switch (location) {
    case 'hort':
      return `Im Hort gelernt: ${n}`;
    case 'zuhause':
      return `Zu Hause gelernt: ${n}`;
    case 'beides':
      return `Im Hort und zu Hause: ${n}`;
    case 'weiss-nicht':
      return `„Weiß ich nicht“: ${n}`;
  }
}

// ------------------------------------------------------------------ Wochenbuch (§19)

export const WEEKBOOK_TEXTS = {
  title: 'Mein Wochenbuch',
  empty: 'Hier sammeln sich deine Wochen, sobald du planst oder zurückschaust.',
  running: 'Läuft gerade',
  past: 'Vergangen',
  calendar: 'So sah deine Woche aus',
  assignments: 'Aufgaben',
  exams: 'Klassenarbeiten',
  dailyReflections: 'Tagesrückblicke',
  weeklyReflection: 'Wochenrückblick',
  insights: 'Entdeckungen aus dieser Woche',
  plan: 'Mitteilungen aus dem Wochenplan',
  withdrawn: 'Steht nicht mehr im Wochenplan',
  notScheduled: 'Nicht eingeplant',
  examTimeUnknown: 'Uhrzeit unbekannt',
} as const;

/** „3 Tagesrückblicke“ (null bei 0). */
export function dailyReflectionCountText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? '1 Tagesrückblick' : `${count} Tagesrückblicke`;
}

export const WEEKLY_REFLECTION_PRESENT_TEXT = 'Wochenrückblick ausgefüllt';

/** „1 Klassenarbeit“ (null bei 0). */
export function examCountText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? '1 Klassenarbeit' : `${count} Klassenarbeiten`;
}

// ------------------------------------------------------------------ Meine Entdeckungen (§20)

export const INSIGHT_TEXTS = {
  title: 'Meine Entdeckungen',
  empty: 'Hier sammelst du, was du über dein Lernen entdeckst.',
  suggestionIntro: 'Das ist in deinen Rückblicken aufgefallen:',
  confirm: 'Stimmt',
  edit: 'Anders sagen',
  decline: 'Passt nicht',
  delete: 'Löschen',
  addOwn: 'Eigene Entdeckung aufschreiben',
  ownPlaceholder: 'Was hast du über dein Lernen entdeckt?',
  declined: 'In Ordnung. Diese Entdeckung wird nicht mehr gezeigt.',
  deleted: 'Gelöscht.',
  saved: 'Gespeichert.',
} as const;

export const INSIGHT_MESSAGES = {
  empty: 'Schreib ein paar Worte auf oder lass es einfach.',
  tooLong: (max: number) => `Das ist ein bisschen lang (höchstens ${max} Zeichen).`,
  notFound: 'Diese Entdeckung gibt es nicht mehr.',
  notOpen: 'Über diese Entdeckung hast du schon entschieden.',
  storage: 'Das hat gerade nicht geklappt. Versuch es bitte noch einmal.',
} as const;

/** Formulierungen der Regeln: Beobachtungen aus eigenen Angaben, nie Eigenschaften. */
export const INSIGHT_RULE_TEXTS = {
  'pausen-geholfen': 'Du hast mehrmals erzählt, dass dir Pausen geholfen haben.',
  'eigener-plan-geholfen': 'Du hast in mehreren Wochen angegeben, dass dir dein eigener Plan geholfen hat.',
  'kleine-pakete': 'Du hast öfter kleine Aufgabenpakete gewählt. Möchtest du das wieder ausprobieren?',
  'ruhe-geholfen': 'Du hast mehrmals erzählt, dass dir Ruhe beim Arbeiten geholfen hat.',
  'bewegung-geholfen': 'Du hast mehrmals erzählt, dass dir Bewegung geholfen hat.',
  'nachfragen-geholfen': 'Du hast mehrmals erzählt, dass dir Nachfragen geholfen hat.',
} as const;

// ------------------------------------------------------------------ Langfristige Entwicklung (§21)

export const DEVELOPMENT_TEXTS = {
  title: 'Wie ich lerne – früher und heute',
  checkInOffer: 'Magst du ein paar Fragen von früher noch einmal beantworten?',
  checkInHint: 'Jede Antwort ist in Ordnung. Du kannst jede Frage überspringen.',
  accept: 'Ja, gern',
  later: 'Später',
  skip: 'Überspringen',
  done: 'Danke! Deine Antworten sind gespeichert.',
  nothingSaved: 'Du hast alles übersprungen. Das ist in Ordnung.',
  intro: 'So hast du dich früher eingeschätzt und so heute. Jede Antwort ist in Ordnung.',
  empty: 'Sobald du die Fragen ein zweites Mal beantwortest, siehst du hier früher und heute nebeneinander.',
  earlier: 'Früher',
  now: 'Heute',
  changed: 'Deine Einschätzung hat sich verändert.',
  unchanged: 'Deine Einschätzung ist gleich geblieben.',
  notAnswered: 'Nicht beantwortet',
} as const;

export const DEVELOPMENT_GROUP_TITLES = {
  interesse: 'Was ich gerne mag',
  kompetenzerleben: 'Was mir leicht fällt',
  selbststaendigkeit: 'Was ich alleine mache',
  aufgabenerledigung: 'Wie ich meine Aufgaben mache',
} as const;

// ------------------------------------------------------------------ Oberfläche (Phase 7, Stufe 2)

/** „Mi, 2. Dez“ – leer bei ungueltigem Datum. */
export function shortDayText(date: IsoDate): string {
  const d = parseIsoDate(date);
  if (!d) return '';
  const weekday = WEEKDAY_SHORT[(d.getUTCDay() + 6) % 7] ?? '';
  return `${weekday}, ${formatShortDate(date)}`;
}

/** „Abgabe Fr, 4. Dez“. */
export function dueDateText(date: IsoDate): string {
  return `Abgabe ${shortDayText(date)}`;
}

/** „Mi, 2. Dez · 10:00 Uhr“ bzw. „Mi, 2. Dez · Uhrzeit unbekannt“ (nie erfunden). */
export function examWhenText(date: IsoDate, time: string | null): string {
  return `${shortDayText(date)} · ${time ? `${time} Uhr` : WEEKBOOK_TEXTS.examTimeUnknown}`;
}

/** „Mi, 2. Dez · 14:00–14:30“ bzw. „Nicht eingeplant“. */
export function packageWhenText(scheduled: { date: IsoDate; startTime: string; endTime: string } | null): string {
  return scheduled ? `${shortDayText(scheduled.date)} · ${scheduled.startTime}–${scheduled.endTime}` : WEEKBOOK_TEXTS.notScheduled;
}

/** „Geschätzt: 30 Min“. */
export function packageMinutesText(minutes: number): string {
  return `Geschätzt: ${formatMinutes(minutes)}`;
}

export const WEEKBOOK_UI_TEXTS = {
  tile: 'Deine Wochen zum Nachschauen',
  open: 'Woche ansehen',
  back: 'Zurück zur Übersicht',
  close: 'Fertig',
  loading: 'Einen Moment …',
  error: 'Das hat gerade nicht geklappt. Du kannst es gleich noch einmal probieren.',
  retry: 'Noch einmal versuchen',
  reflectionMissing: 'Für diese Woche gibt es noch keinen Wochenrückblick. Du kannst jederzeit zurückschauen.',
  examReflection: 'Rückblick zur Arbeit ausgefüllt',
  examTopics: 'Themen',
  withdrawnNote: 'Steht nicht mehr im Wochenplan',
  manualTask: 'Selbst eingetragen',
  development: 'Meine Entwicklung',
  openReview: 'Wochenrückblick ansehen',
  numbers: 'Deine Woche in Zahlen',
} as const;

export const REVIEW_UI_TEXTS = {
  button: 'Wochenrückblick',
  close: 'Schließen',
  back: 'Zurück',
  finish: 'Fertig',
  note: 'Alles ist freiwillig. Jede Antwort ist in Ordnung.',
  answersTitle: 'Deine Antworten',
  reflectionTitle: 'Deine Gedanken zur Woche',
  notAnswered: 'Nicht beantwortet',
  otherLabel: 'Eigene Idee',
  future: 'Diese Woche hat noch nicht angefangen. Zurückschauen kannst du ab dem Montag dieser Woche.',
} as const;

export const PLANNING_IDEAS_UI_TEXTS = {
  lead: 'Das wolltest du diese Woche anders machen:',
  close: 'Schließen',
} as const;

export const INSIGHT_UI_TEXTS = {
  tile: 'Was du über dein Lernen herausfindest',
  mineTitle: 'Deine Entdeckungen',
  editLabel: 'Entdeckung ändern',
  cancel: 'Abbrechen',
  save: 'Speichern',
  askDelete: 'Wirklich löschen?',
  deleteYes: 'Ja, löschen',
  deleteNo: 'Nein',
  close: 'Fertig',
} as const;

export const INSIGHT_STATUS_LABELS = {
  vorgeschlagen: 'Vorschlag',
  bestaetigt: 'Bestätigt',
  geaendert: 'Mit deinen Worten',
} as const;

export const DEVELOPMENT_UI_TEXTS = {
  sheetTitle: 'Fragen von früher',
  save: 'Speichern',
  cancel: 'Abbrechen',
  close: 'Fertig',
} as const;
