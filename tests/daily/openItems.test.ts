import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from '../helpers';
import type { EigenwaertsDatabase } from '../../src/storage';
import {
  listOpenItems,
  loadDayView,
  loadWeekProgressLines,
  moveBackToTray,
  rescheduleItem,
  setItemStatus,
} from '../../src/features/daily/services';
import {
  OPEN_ITEM_OPTIONS,
  OPEN_ITEM_QUESTION,
  OPEN_ITEMS_TEXTS,
  deadlineNote,
  openOptionsFor,
  type OpenItem,
} from '../../src/features/daily/logic';
import { ALL_REQUIRED_DONE_TEXT } from '../../src/features/homework/logic';
import { listUnscheduledPackages } from '../../src/features/homework/services';
import { listUnscheduledExamPackages } from '../../src/features/exams/services';
import {
  FRI,
  KW49,
  NEXT_MON,
  PKG_DE,
  PKG_MA,
  PKG_MA_FREI,
  SAT,
  THU,
  WED,
  allStrings,
  dumpStores,
  expectFriendly,
  opts,
  planWednesday,
  seed,
} from './fixtures';

let db: EigenwaertsDatabase;
let learnPkgId: string;

beforeEach(async () => {
  db = await freshDb();
  ({ learnPkgId } = await seed(db));
  await planWednesday(db, learnPkgId);
});

const ids = (items: OpenItem[]) => items.map((i) => i.ref.id);

describe('Noch offene Aufgaben (§16)', () => {
  it('während der Zeit nichts offen; nach dem Ende eingeplanter Pakete schon', async () => {
    let open = await listOpenItems(db, { date: WED, time: '14:10' });
    expect(open.total).toBe(0);
    open = await listOpenItems(db, { date: WED, time: '15:30' });
    expect(ids(open.required)).toEqual([PKG_MA]);
    expect(ids(open.learning)).toEqual([learnPkgId]);
    expect(open.question).toBe(OPEN_ITEM_QUESTION);
  });

  it('Eintrag mit sachlichen Angaben, Frage und drei Optionen als Daten', async () => {
    const open = await listOpenItems(db, { date: THU, time: '09:00' });
    const ma = open.required.find((i) => i.ref.id === PKG_MA);
    expect(ma).toMatchObject({
      reason: 'zeit-vorbei',
      plannedDate: WED,
      plannedStart: '14:00',
      plannedText: 'War eingeplant: Mi 2. Dez, 14:00 Uhr',
      question: OPEN_ITEM_QUESTION,
      deadlineNote: null,
      deadlinePassed: false,
    });
    expect(ma?.options.map((o) => [o.id, o.action])).toEqual([
      ['neue-zeit', 'reschedule'],
      ['anderer-tag', 'reschedule'],
      ['zurueck', 'unschedule'],
    ]);
    expect(openOptionsFor('nicht-eingeplant').map((o) => o.id)).toEqual(['neue-zeit', 'anderer-tag']);
  });

  it('Abgabe überschritten wird sachlich erkennbar (nur bei bekanntem Datum, ohne Vorwurf)', async () => {
    const open = await listOpenItems(db, { date: NEXT_MON, time: '09:00' });
    const de = open.required.find((i) => i.ref.id === PKG_DE);
    expect(de?.deadlineNote).toBe('Abgabe war am Fr 4. Dez');
    expect(de?.deadlinePassed).toBe(true);
    const ma = open.required.find((i) => i.ref.id === PKG_MA);
    expect(ma?.deadlineNote).toBeNull(); // Abgabe unbekannt → keine Aussage
    expect(deadlineNote(FRI, FRI)).toBe('Abgabe ist heute');
    expect(deadlineNote(FRI, THU)).toBe('Abgabe am Fr 4. Dez');
    expect(deadlineNote(null, THU)).toBeNull();
    for (const t of [...allStrings(open), ...allStrings(OPEN_ITEMS_TEXTS), ...allStrings(OPEN_ITEM_OPTIONS), OPEN_ITEM_QUESTION]) expectFriendly(t);
  });

  it('nicht eingeplant: nur bei naher Abgabe oder nach der Schulwoche; freiwillig getrennt', async () => {
    await moveBackToTray(db, { type: 'assignmentPackage', id: PKG_DE }, opts());
    // Mittwoch: Abgabe Fr ist noch nicht nah, Woche läuft → nicht offen
    expect(ids((await listOpenItems(db, { date: WED, time: '08:00' })).required)).toEqual([]);
    // Donnerstag: Abgabe morgen → offen, noch nicht eingeplant
    const thu = await listOpenItems(db, { date: THU, time: '08:00' });
    expect(thu.required.find((i) => i.ref.id === PKG_DE)).toMatchObject({ reason: 'nicht-eingeplant', plannedText: OPEN_ITEMS_TEXTS.notScheduled, deadlineNote: 'Abgabe am Fr 4. Dez' });
    expect(thu.optional).toEqual([]);
    // Samstag: Schulwoche vorbei → auch das freiwillige Paket, getrennt von Pflicht
    const sat = await listOpenItems(db, { date: SAT, time: '10:00' });
    expect(ids(sat.optional)).toEqual([PKG_MA_FREI]);
    expect(ids(sat.required)).not.toContain(PKG_MA_FREI);
    expect(sat.optional[0]?.required).toBe(false);
  });

  it('geschaffte und künftige Pakete sind nicht offen; Lernpakete vergangener Arbeiten auch nicht', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    const open = await listOpenItems(db, { date: THU, time: '09:00' });
    expect(ids(open.required)).toEqual([PKG_DE]);
    expect(ids(open.learning)).toEqual([learnPkgId]);
    const afterExam = await listOpenItems(db, { date: '2026-12-12', time: '09:00' });
    expect(afterExam.learning).toEqual([]);
    // … aber das Lernpaket bleibt unverändert gespeichert
    expect((await db.get('examLearningPackages', learnPkgId))?.status).toBe('offen');
  });

  it('(13) NICHTS passiert automatisch: Lesen verschiebt, löscht und bestraft nichts', async () => {
    const before = await dumpStores(db);
    for (const now of [
      { date: THU, time: '09:00' },
      { date: SAT, time: '10:00' },
      { date: NEXT_MON, time: null },
      { date: '2027-01-15', time: '12:00' },
    ]) {
      await listOpenItems(db, now);
      await loadDayView(db, now.date, { now });
    }
    expect(await dumpStores(db)).toEqual(before);
  });

  it('(13) neu einplanen (neue Zeit / anderer Tag) und zurück in die Leiste – nur auf Wunsch, ohne Verlust', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'angefangen', opts(THU));
    const now = { date: THU, time: '09:00' };
    // neue Zeit am selben Tag
    const moved = await rescheduleItem(db, { type: 'assignmentPackage', id: PKG_MA }, { date: THU, startTime: '14:00' }, opts(THU));
    expect(moved.ok && moved.action).toBe('moved');
    let open = await listOpenItems(db, now);
    expect(ids(open.required)).toEqual([PKG_DE]);
    const ma = await db.get('assignmentPackages', PKG_MA);
    expect(ma?.status).toBe('angefangen'); // Stand bleibt
    expect(ma?.pages).toEqual([24, 25, 26, 27]); // keine Seite verloren
    expect((await db.getAll('calendarEvents')).filter((e) => e.packageRef?.id === PKG_MA)).toHaveLength(1); // nie doppelt

    // anderer Tag für das Lernpaket
    const learn = await rescheduleItem(db, { type: 'examLearningPackage', id: learnPkgId }, { date: FRI, startTime: '14:00' }, opts(THU));
    expect(learn.ok).toBe(true);

    // vorläufig zurück in den Aufgabenbereich
    const back = await moveBackToTray(db, { type: 'assignmentPackage', id: PKG_DE }, opts(THU));
    expect(back.ok && back.pkg.calendarEventId).toBeNull();
    expect(back.ok && back.pkg.status).toBe('offen');
    expect((await listUnscheduledPackages(db, KW49)).map((i) => i.pkg.id)).toContain(PKG_DE);
    const backLearn = await moveBackToTray(db, { type: 'examLearningPackage', id: learnPkgId }, opts(THU));
    expect(backLearn.ok).toBe(true);
    expect((await listUnscheduledExamPackages(db, opts(THU))).flatMap((g) => g.items.map((i) => i.pkg.id))).toContain(learnPkgId);

    open = await listOpenItems(db, now);
    // Deutsch: Abgabe morgen → weiter als „noch nicht eingeplant“ sichtbar, nichts verschwindet
    expect(open.required.map((i) => [i.ref.id, i.reason])).toEqual([[PKG_DE, 'nicht-eingeplant']]);
  });

  it('Kollisionsregeln gelten auch hier (Schule abgelehnt, Freizeit mit Rückfrage)', async () => {
    const school = await rescheduleItem(db, { type: 'assignmentPackage', id: PKG_MA }, { date: THU, startTime: '09:00' }, opts(THU));
    expect(school.ok).toBe(false);
    const play = await rescheduleItem(db, { type: 'assignmentPackage', id: PKG_MA }, { date: WED, startTime: '17:30' }, opts(THU));
    expect(!play.ok && play.needsConfirmation).toBe(true);
    const confirmed = await rescheduleItem(db, { type: 'assignmentPackage', id: PKG_MA }, { date: WED, startTime: '17:30', confirmed: true }, opts(THU));
    expect(confirmed.ok).toBe(true);
    const gone = await rescheduleItem(db, { type: 'assignmentPackage', id: 'paket:gibt-es-nicht' }, { date: THU, startTime: '14:00' }, opts(THU));
    expect(gone.ok).toBe(false);
  });
});

describe('Fortschritt (sachlich) – (12) freiwillig beeinflusst Pflicht nicht', () => {
  it('alle Pflicht geschafft, freiwillig offen → „Alle Pflichtaufgaben dieser Woche bearbeitet“', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_DE }, 'geschafft', opts());
    const lines = await loadWeekProgressLines(db, KW49);
    expect(lines[0]).toEqual({ kind: 'woche', text: ALL_REQUIRED_DONE_TEXT, symbol: '✓' });
    expect(lines.map((l) => l.text)).toEqual([ALL_REQUIRED_DONE_TEXT, 'Deutschpaket geschafft', 'Mathepaket geschafft', '0 von 1 freiwilligen Paket geschafft']);
    for (const l of lines) expectFriendly(l.text);
  });

  it('freiwillig geschafft, Pflicht offen → kein „Alle …“, Zählung getrennt', async () => {
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA_FREI }, 'geschafft', opts());
    await setItemStatus(db, { type: 'assignmentPackage', id: PKG_MA }, 'geschafft', opts());
    const lines = await loadWeekProgressLines(db, KW49);
    expect(lines.map((l) => l.text)).toEqual(['Noch 1 Pflichtaufgabe offen', 'Noch 1 Deutschpaket offen', 'Mathepaket geschafft', '1 von 1 freiwilligen Paket geschafft']);
  });

  it('keine Daten → keine Aussage', async () => {
    expect(await loadWeekProgressLines(db, '2026-KW51')).toEqual([]);
  });
});
