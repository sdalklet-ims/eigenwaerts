import { describe, expect, it } from 'vitest';
import {
  assignHortContainers,
  buildDisplacedPrompt,
  resizeOrMoveHort,
} from '../../src/features/calendar/logic';
import { T0, T1, TUESDAY, ev, fixedClock, hort } from './fixtures';

const h = hort('h:1', '12:30', '16:00');

describe('assignHortContainers', () => {
  it('ordnet vollständig enthaltene Aufgaben zu und markiert teilweise außerhalb liegende', () => {
    const inside = ev('a:in', 'aufgabe', '13:00', '13:30');
    const edge = ev('a:edge', 'aufgabe', '12:30', '16:00');
    const partial = ev('a:part', 'aufgabe', '15:45', '16:15', { hortContainerId: 'h:1' });
    const outside = ev('a:out', 'aufgabe', '17:00', '17:30');
    const otherDay = ev('a:tue', 'aufgabe', '13:00', '13:30', { date: TUESDAY });
    const sport = ev('s', 'sport', '14:00', '15:00');
    const play = ev('p', 'spielen', '14:00', '14:30');
    const input = [inside, edge, partial, outside, otherDay, sport, play];
    const res = assignHortContainers(input, [h], { clock: fixedClock() });

    expect(res.events).toHaveLength(input.length); // nichts geht verloren
    const by = Object.fromEntries(res.events.map((e) => [e.id, e]));
    expect(by['a:in']?.hortContainerId).toBe('h:1');
    expect(by['a:edge']?.hortContainerId).toBe('h:1');
    expect(by['a:part']).toMatchObject({ hortContainerId: null, startTime: '15:45', endTime: '16:15', updatedAt: T1 });
    expect(by['a:out']).toBe(outside); // unverändert = dasselbe Objekt
    expect(by['a:tue']?.hortContainerId).toBeNull();
    expect(by['s']?.hortContainerId).toBeNull();
    expect(by['p']?.hortContainerId).toBe('h:1');
    expect(res.partiallyOutsideIds).toEqual(['a:part']);
    expect(res.info['a:part']).toEqual({ placement: 'partial', hortId: null, partialHortIds: ['h:1'] });
    expect(res.info['a:in']).toEqual({ placement: 'inside', hortId: 'h:1', partialHortIds: [] });
    expect(res.info['a:out']?.placement).toBe('outside');
    expect(res.info['s']).toBeUndefined();
    // Eingabe nicht verändert
    expect(partial.hortContainerId).toBe('h:1');
  });

  it('ohne Uhr bleibt updatedAt erhalten', () => {
    const res = assignHortContainers([ev('a', 'aufgabe', '13:00', '13:30')], [h]);
    expect(res.events[0]).toMatchObject({ hortContainerId: 'h:1', updatedAt: T0 });
  });
});

describe('resizeOrMoveHort', () => {
  const mathe = ev('a:ma', 'aufgabe', '13:00', '13:30', { title: 'Mathe', hortContainerId: 'h:1' });
  const deutsch = ev('a:de', 'aufgabe', '15:00', '15:45', { title: 'Deutsch', hortContainerId: 'h:1' });
  const elsewhere = ev('a:x', 'aufgabe', '17:00', '17:30');
  const tasks = [mathe, deutsch, elsewhere];

  it('(10) Hort verkürzen verliert keine Aufgabe und plant nichts um', () => {
    const before = structuredClone(tasks);
    const res = resizeOrMoveHort(h, '12:30', '14:30', tasks, { clock: fixedClock() });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.hort).toMatchObject({ startTime: '12:30', endTime: '14:30', updatedAt: T1 });
    expect(h.endTime).toBe('16:00'); // immutabel
    expect(res.change).toBe('endsEarlier');
    expect(res.displacedEventIds).toEqual(['a:de']);
    expect(res.message).toBe('Eine Aufgabe liegt jetzt außerhalb der Hortzeit. Sie bleibt in deinem Kalender.');
    expect(tasks).toEqual(before); // keine Aufgabe verändert, verschoben oder gelöscht
    // Nach erneuter Zuordnung ist Deutsch weiterhin da, nur nicht mehr im Hort.
    const re = assignHortContainers(tasks, [res.hort]);
    expect(re.events.map((e) => e.id)).toEqual(['a:ma', 'a:de', 'a:x']);
    expect(re.events[1]).toMatchObject({ startTime: '15:00', endTime: '15:45', hortContainerId: null });
    expect(re.info['a:de']?.placement).toBe('outside');
    // teilweise herausragende Aufgabe wird als solche markiert
    const cut = resizeOrMoveHort(h, '12:30', '15:30', tasks, { clock: fixedClock() });
    expect(cut).toMatchObject({ ok: true, displacedEventIds: ['a:de'] });
    if (cut.ok) expect(assignHortContainers(tasks, [cut.hort]).partiallyOutsideIds).toEqual(['a:de']);
  });

  it('verlängern verdrängt nichts', () => {
    const res = resizeOrMoveHort(h, '12:00', '17:00', tasks, { clock: fixedClock() });
    expect(res).toMatchObject({ ok: true, change: 'longer', displacedEventIds: [], message: null });
  });

  it('verschieben und später beginnen werden erkannt', () => {
    const moved = resizeOrMoveHort(h, '13:30', '17:00', tasks, { clock: fixedClock() });
    expect(moved).toMatchObject({ ok: true, change: 'moved', displacedEventIds: ['a:ma'] });
    const later = resizeOrMoveHort(h, '14:00', '16:00', tasks, { clock: fixedClock() });
    expect(later).toMatchObject({ ok: true, change: 'startsLater', displacedEventIds: ['a:ma'] });
    const both = resizeOrMoveHort(h, '14:00', '14:30', tasks, { clock: fixedClock() });
    expect(both).toMatchObject({ ok: true, displacedEventIds: ['a:ma', 'a:de'] });
    if (both.ok) expect(both.message).toBe('2 Aufgaben liegen jetzt außerhalb der Hortzeit. Sie bleiben in deinem Kalender.');
  });

  it('unveränderte Zeiten liefern denselben Hort', () => {
    const res = resizeOrMoveHort(h, '12:30', '16:00', tasks, { clock: fixedClock() });
    expect(res).toMatchObject({ ok: true, change: 'unchanged', displacedEventIds: [] });
    if (res.ok) expect(res.hort).toBe(h);
  });

  it('berücksichtigt auch Aufgaben ohne gesetzte hortContainerId, die im alten Hort lagen', () => {
    const t = ev('a:n', 'aufgabe', '15:30', '16:00');
    const res = resizeOrMoveHort(h, '12:30', '15:00', [t], { clock: fixedClock() });
    expect(res).toMatchObject({ ok: true, displacedEventIds: ['a:n'] });
  });

  it('lehnt ungültige Hortzeiten ab, ohne etwas zu verändern', () => {
    const c = { clock: fixedClock() };
    expect(resizeOrMoveHort(h, '12:30', '12:40', tasks, c)).toMatchObject({ ok: false, reason: 'too_short' });
    expect(resizeOrMoveHort(h, '12:35', '14:00', tasks, c)).toMatchObject({ ok: false, reason: 'off_grid' });
    expect(resizeOrMoveHort(h, '06:00', '14:00', tasks, c)).toMatchObject({ ok: false, reason: 'outside_day' });
    expect(resizeOrMoveHort(h, 'xx', '14:00', tasks, c)).toMatchObject({ ok: false, reason: 'invalid_time' });
  });
});

describe('buildDisplacedPrompt', () => {
  it('formuliert die Rückfrage im vorgegebenen Stil', () => {
    expect(buildDisplacedPrompt('Mathe')).toBe(
      'Du möchtest heute früher aus dem Hort gehen. Wann möchtest du stattdessen Mathe machen?',
    );
    expect(buildDisplacedPrompt('Deutsch', 'startsLater')).toBe(
      'Du möchtest heute später in den Hort gehen. Wann möchtest du stattdessen Deutsch machen?',
    );
    expect(buildDisplacedPrompt('  ', 'moved')).toBe('Deine Hortzeit ist heute anders. Wann möchtest du stattdessen deine Aufgabe machen?');
  });
});
