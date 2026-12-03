// Wann darf der Hinweis „Neue Version“ erscheinen? (rein, getestet in tests/app/updateGate.test.ts)
//
// Der Hinweis soll nie mitten in einer Eingabe oder Geste auftauchen: nicht, solange ein
// Fenster (Sheet/Dialog) offen ist, ein Textfeld den Fokus hat oder ein Finger/Stift auf dem
// Bildschirm liegt (z.B. beim Ziehen im Kalender – der Hinweis wuerde sonst das Raster
// verschieben). Er wartet dann ruhig, bis das Kind fertig ist.

export interface UpdateGateState {
  /** Ein modales Fenster (<dialog open>) ist offen. */
  dialogOpen: boolean;
  /** Der Fokus liegt in einem Eingabefeld (Text, Zahl, Datum …). */
  editing: boolean;
  /** Ein Finger, Stift oder eine Maustaste ist gerade gedrueckt. */
  pointerDown: boolean;
}

export function canShowUpdateNow(state: UpdateGateState): boolean {
  return !state.dialogOpen && !state.editing && !state.pointerDown;
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image']);

/** Ist das Element ein Feld, in das gerade getippt wird? */
export function isEditingElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') return !NON_TEXT_INPUTS.has(((el as HTMLInputElement).type || 'text').toLowerCase());
  return (el as HTMLElement).isContentEditable === true;
}

/** Texte des Hinweises (kindgerecht, ohne Druck; „Später“ ist immer moeglich). */
export const UPDATE_TEXTS = {
  message: 'Es gibt eine neue Version von eigenwärts. Deine Pläne und Antworten bleiben erhalten.',
  now: 'Jetzt aktualisieren',
  later: 'Später',
} as const;
