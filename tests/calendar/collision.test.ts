import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAY_BOUNDS,
  PLACEMENT_MESSAGES,
  canPlace,
  makeDayBounds,
  pairOutcome,
  type PlacementResult,
} from '../../src/features/calendar/logic';
import type { CollisionClass } from '../../src/types';
import { TUESDAY, ev, hort } from './fixtures';

const B = DEFAULT_DAY_BOUNDS;
const schule = ev('t:schule', 'schule', '08:00', '12:15', { title: 'Schule' });
const sport = ev('t:sport', 'sport', '15:00', '16:00', { title: 'Fußball' });
const hortH = hort('h:1', '12:30', '16:00');
const spielen = ev('t:spielen', 'spielen', '16:30', '17:30', { title: 'Spielen mit Fantasia' });
const mathe = ev('t:mathe', 'aufgabe', '13:00', '13:30', { title: 'Mathe' });
const world = [schule, sport, hortH, spielen, mathe];

function rejected(r: PlacementResult) {
  if (r.ok) throw new Error('erwartet: abgelehnt');
  return r;
}

describe('canPlace – Grundprüfungen', () => {
  it('(6) 15-Min-Paket wird im 30-Min-Raster auf eine Viertelstunde platziert', () => {
    const paket = ev('t:p', 'aufgabe', '13:45', '14:00');
    expect(canPlace(paket, world, B)).toEqual({ ok: true, needsConfirmation: false });
  });

  it('lehnt zu kurze, nicht gerasterte, ungültige und außerhalb liegende Zeiten ab', () => {
    expect(rejected(canPlace(ev('x', 'aufgabe', '13:45', '13:50'), [], B)).reason).toBe('too_short');
    expect(rejected(canPlace(ev('x', 'aufgabe', '14:00', '14:00'), [], B)).reason).toBe('too_short');
    expect(rejected(canPlace(ev('x', 'aufgabe', '14:00', '13:00'), [], B)).reason).toBe('too_short');
    expect(rejected(canPlace(ev('x', 'aufgabe', '13:40', '14:10'), [], B)).reason).toBe('off_grid');
    expect(rejected(canPlace(ev('x', 'aufgabe', '1x:00', '14:00'), [], B)).reason).toBe('invalid_time');
    const out = rejected(canPlace(ev('x', 'aufgabe', '06:45', '07:15'), [], B));
    expect(out.reason).toBe('outside_day');
    expect(out.message).toContain('07:00');
    expect(rejected(canPlace(ev('x', 'aufgabe', '19:45', '20:15'), [], B)).reason).toBe('outside_day');
    expect(canPlace(ev('x', 'aufgabe', '19:45', '20:00'), [], B).ok).toBe(true);
    expect(rejected(canPlace(ev('x', 'aufgabe', '07:00', '07:30'), [], makeDayBounds('08:00', '18:00'))).reason).toBe('outside_day');
  });

  it('ignoriert andere Tage und den Kandidaten selbst', () => {
    expect(canPlace({ ...mathe, startTime: '13:15', endTime: '13:45' }, world, B).ok).toBe(true);
    expect(canPlace(ev('x', 'aufgabe', '09:00', '09:30', { date: TUESDAY }), world, B).ok).toBe(true);
  });

  it('Berühren ist keine Kollision', () => {
    expect(canPlace(ev('x', 'aufgabe', '12:15', '12:30'), world, B)).toEqual({ ok: true, needsConfirmation: false });
  });
});

describe('canPlace – Aufgaben', () => {
  it('(8) Aufgabe im Hort ist erlaubt', () => {
    expect(canPlace(ev('x', 'aufgabe', '14:00', '14:45'), world, B)).toEqual({ ok: true, needsConfirmation: false });
  });

  it('(9) Aufgabe in Schultermin wird abgelehnt', () => {
    const r = rejected(canPlace(ev('x', 'aufgabe', '11:00', '11:30'), world, B));
    expect(r.reason).toBe('overlaps_exclusive');
    expect(r.conflictWithIds).toEqual(['t:schule']);
    expect(r.message).toBe('Um diese Zeit ist schon Schule. Such dir gern eine andere Zeit aus.');
  });

  it('(9) Aufgabe in Sporttermin wird abgelehnt – auch wenn er im Hort liegt', () => {
    const r = rejected(canPlace(ev('x', 'aufgabe', '15:45', '16:15'), world, B));
    expect(r.reason).toBe('overlaps_exclusive');
    expect(r.conflictWithIds).toEqual(['t:sport']);
  });

  it('Aufgaben überlappen sich nie', () => {
    const r = rejected(canPlace(ev('x', 'lernen', '13:15', '13:45'), world, B));
    expect(r.reason).toBe('overlaps_task');
    expect(r.conflictWithIds).toEqual(['t:mathe']);
    // jede Lage, die Mathe schneidet, wird abgelehnt
    for (let s = 12 * 60 + 45; s < 13 * 60 + 30; s += 15) {
      const start = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      const endM = s + 15;
      const end = `${String(Math.floor(endM / 60)).padStart(2, '0')}:${String(endM % 60).padStart(2, '0')}`;
      expect(canPlace(ev('x', 'aufgabe', start, end), world, B).ok).toBe(endM <= 13 * 60);
    }
  });

  it('Aufgabe auf geplanter Freizeit wird nicht still erlaubt (Rückfrage)', () => {
    const r = canPlace(ev('x', 'aufgabe', '17:00', '17:30'), world, B);
    expect(r).toMatchObject({
      ok: true,
      needsConfirmation: true,
      overlapsFlexibleIds: ['t:spielen'],
      confirmWithIds: ['t:spielen'],
    });
    if (r.ok && r.needsConfirmation) expect(r.message).toContain('Spielen mit Fantasia');
  });

  it('Ablehnung hat Vorrang vor Rückfrage', () => {
    const r = rejected(canPlace(ev('x', 'aufgabe', '17:00', '17:30'), [...world, ev('t:tanz', 'tanzen', '17:15', '18:00')], B));
    expect(r.reason).toBe('overlaps_exclusive');
  });
});

describe('canPlace – exklusive Termine, Rahmen, flexibel', () => {
  it('exklusiv nicht über exklusiv oder Aufgaben', () => {
    expect(rejected(canPlace(ev('x', 'sport', '11:00', '12:00'), world, B)).reason).toBe('overlaps_exclusive');
    const r = rejected(canPlace(ev('x', 'tanzen', '13:00', '14:00'), world, B));
    expect(r.reason).toBe('covers_task');
    expect(r.conflictWithIds).toEqual(['t:mathe']);
  });

  it('exklusiv darf im Hort-Rahmen liegen', () => {
    expect(canPlace(ev('x', 'sport', '14:00', '14:45'), world, B).ok).toBe(true);
  });

  it('exklusiv über Freizeit braucht eine Rückfrage', () => {
    expect(canPlace(ev('x', 'sport', '16:30', '17:00'), world, B)).toMatchObject({ ok: true, needsConfirmation: true });
  });

  it('Rahmen darf unter/über flexiblen liegen, nicht über einem anderen Rahmen', () => {
    expect(canPlace(hort('h:2', '16:15', '18:00'), [spielen], B)).toEqual({ ok: true, needsConfirmation: false });
    expect(rejected(canPlace(hort('h:2', '15:00', '17:00'), world, B)).reason).toBe('overlaps_frame');
    expect(canPlace(ev('x', 'spielen', '13:00', '14:00'), [hortH], B).ok).toBe(true);
  });

  it('flexibel auf Aufgabe fragt nach; flexibel auf flexibel ist erlaubt', () => {
    expect(canPlace(ev('x', 'freizeit', '13:00', '13:15'), world, B)).toMatchObject({
      ok: true, needsConfirmation: true, overlapsFlexibleIds: ['x'], confirmWithIds: ['t:mathe'],
    });
    expect(canPlace(ev('x', 'freizeit', '17:00', '18:00'), world, B)).toEqual({ ok: true, needsConfirmation: false });
  });

  it('Regelmatrix ist symmetrisch in "erlaubt/Rückfrage/abgelehnt"', () => {
    const classes: CollisionClass[] = ['exklusiv', 'rahmen', 'aufgabe', 'flexibel'];
    const kind = (o: string) => (o === 'ok' || o === 'confirm' ? o : 'reject');
    for (const a of classes) for (const b of classes) expect(kind(pairOutcome(a, b))).toBe(kind(pairOutcome(b, a)));
  });

  it('Meldungen sind freundlich und ohne Vorwurf', () => {
    const texts = [
      PLACEMENT_MESSAGES.invalid_time(), PLACEMENT_MESSAGES.too_short(), PLACEMENT_MESSAGES.off_grid(),
      PLACEMENT_MESSAGES.outside_day(B), PLACEMENT_MESSAGES.overlaps_exclusive(), PLACEMENT_MESSAGES.covers_task(),
      PLACEMENT_MESSAGES.overlaps_task(), PLACEMENT_MESSAGES.overlaps_frame(),
      PLACEMENT_MESSAGES.confirm_cover_flexible(), PLACEMENT_MESSAGES.confirm_flexible_on_planned(),
    ];
    for (const t of texts) {
      expect(t.length).toBeLessThan(110);
      expect(t).not.toMatch(/falsch|fehler|nicht erlaubt|verboten|darfst nicht|!/i);
    }
  });
});
