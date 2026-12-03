import type { CSSProperties } from 'react';
import '../../../styles/weekbook.css';
import { colorStyle } from './format';
import { CheckSymbol } from './symbols';
import type { MiniCalendarBlock, MiniCalendarView, WeekBlockKind } from './types';

/** Standardfarbe je Art, wenn kein Fach gesetzt ist. Hort hat keine Farbe, sondern einen gestrichelten Rahmen. */
const KIND_COLOR: Readonly<Record<WeekBlockKind, string>> = {
  schule: '--color-sky',
  hort: '--color-sage',
  fest: '--color-lilac',
  aufgabe: '--color-sky',
  lernen: '--color-sky',
  persoenlich: '--color-blossom',
  freizeit: '--color-apricot',
  pruefung: '--color-butter',
};

export interface MiniCalendarProps {
  view: MiniCalendarView;
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));

/**
 * Miniatur einer Woche: Spalten je Tag, Blöcke als schmale Streifen nach Zeit.
 * Hort als gestrichelter Rahmen, erledigte Pakete mit Haken. Rein dekorativ (aria-hidden),
 * die Zahlen stehen als Text in der Wochenkarte.
 */
export function MiniCalendar({ view }: MiniCalendarProps) {
  const columns = Math.max(1, view.dayLabels.length);
  const span = Math.max(1, view.toMinute - view.fromMinute);

  const blockStyle = (block: MiniCalendarBlock): CSSProperties => {
    const top = clampPercent(((block.startMinute - view.fromMinute) / span) * 100);
    const bottom = clampPercent(((block.endMinute - view.fromMinute) / span) * 100);
    const column = Math.min(columns - 1, Math.max(0, block.column));
    return {
      '--wbk-col': column,
      '--wbk-top': `${top}%`,
      '--wbk-h': `${Math.max(bottom - top, 1.5)}%`,
      ...colorStyle(block.colorVar ?? KIND_COLOR[block.kind]),
    } as CSSProperties;
  };

  return (
    <div className="wbk-mini" aria-hidden="true" style={{ '--wbk-cols': columns } as CSSProperties}>
      <div className="wbk-mini__head">
        {view.dayLabels.map((label, index) => (
          <span key={`${label}-${index}`}>{label}</span>
        ))}
      </div>
      <div className="wbk-mini__grid">
        {view.dayLabels.map((_, index) => (
          <span key={`col-${index}`} className="wbk-mini__col" />
        ))}
        {view.blocks.map((block) => (
          <span
            key={block.id}
            className={`wbk-mini__block wbk-mini__block--${block.kind}`}
            style={blockStyle(block)}
          >
            {block.done ? <CheckSymbol size={11} /> : null}
          </span>
        ))}
      </div>
    </div>
  );
}
