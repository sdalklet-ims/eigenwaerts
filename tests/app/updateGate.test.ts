import { describe, expect, it } from 'vitest';
import { UPDATE_TEXTS, canShowUpdateNow, isEditingElement } from '../../src/hooks/updateGate';

describe('Update-Hinweis: nie mitten in einer Eingabe', () => {
  it('erscheint nur ohne offenes Fenster, ohne Tippen und ohne Finger auf dem Bildschirm', () => {
    expect(canShowUpdateNow({ dialogOpen: false, editing: false, pointerDown: false })).toBe(true);
    expect(canShowUpdateNow({ dialogOpen: true, editing: false, pointerDown: false })).toBe(false);
    expect(canShowUpdateNow({ dialogOpen: false, editing: true, pointerDown: false })).toBe(false);
    expect(canShowUpdateNow({ dialogOpen: false, editing: false, pointerDown: true })).toBe(false);
  });

  it('erkennt Eingabefelder, aber nicht Knöpfe oder Auswahlkästchen', () => {
    const el = (html: string) => {
      const d = document.createElement('div');
      d.innerHTML = html;
      return d.firstElementChild;
    };
    expect(isEditingElement(el('<input type="text">'))).toBe(true);
    expect(isEditingElement(el('<input>'))).toBe(true);
    expect(isEditingElement(el('<input type="number">'))).toBe(true);
    expect(isEditingElement(el('<textarea></textarea>'))).toBe(true);
    expect(isEditingElement(el('<input type="checkbox">'))).toBe(false);
    expect(isEditingElement(el('<input type="radio">'))).toBe(false);
    expect(isEditingElement(el('<button>OK</button>'))).toBe(false);
    expect(isEditingElement(null)).toBe(false);
  });

  it('Texte sind freundlich, ohne Druck, und „Später“ ist möglich', () => {
    expect(UPDATE_TEXTS.later).toBe('Später');
    expect(UPDATE_TEXTS.message).toMatch(/bleiben erhalten/);
    expect(Object.values(UPDATE_TEXTS).join(' ')).not.toMatch(/sofort|muss|musst|sonst|verlier|!/i);
  });
});
