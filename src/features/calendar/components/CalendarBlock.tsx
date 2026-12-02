import type { CSSProperties } from 'react';
import { AnimatedCheck } from '../../homework/components/AnimatedCheck';
import { StatusMark } from '../../homework/components/StatusMark';
import { formatMinute } from './format';
import { KIND_SYMBOL } from './kinds';
import type { Placement } from './layout';
import type { GridBlock, GridBlockStatus } from './types';

/** Unter dieser Höhe (px) steht Titel und Zeit in einer Zeile (15-Min-Blöcke). */
const SHORT_BLOCK_PX = 36;
/** Unter dieser Höhe (px) zweizeilig, aber eng gesetzt (30-/45-Min-Blöcke). */
const COMPACT_BLOCK_PX = 64;

export function blockStatus(block: GridBlock): GridBlockStatus {
  if (block.done === true || block.status === 'geschafft') return 'geschafft';
  if (block.status === 'angefangen') return 'angefangen';
  return 'offen';
}

/** Nur echte CSS-Variablennamen ("--color-sage") werden übernommen. */
function colorVarValue(colorVar: string | undefined): string | null {
  if (!colorVar) return null;
  return /^--[a-z][a-z0-9-]*$/i.test(colorVar) ? `var(${colorVar})` : null;
}

export interface CalendarBlockProps {
  block: GridBlock;
  placement: Placement;
  /** Ausgeschriebener Tagesname für die Beschriftung, z. B. "Dienstag". */
  dayName: string;
  nested?: boolean;
  /** Ausgewählt: Griffe zur Größenänderung werden angezeigt (DayColumn). */
  selected?: boolean;
  /** Wird gerade gezogen: Original bleibt blass an seinem Platz. */
  source?: boolean;
  onTap?: (id: string) => void;
}

export function CalendarBlock({ block, placement, dayName, nested = false, selected = false, source = false, onTap }: CalendarBlockProps) {
  const status = blockStatus(block);
  const done = status === 'geschafft';
  const start = formatMinute(block.startMin);
  const end = formatMinute(block.endMin);
  const short = placement.height < SHORT_BLOCK_PX;
  const compact = !short && placement.height < COMPACT_BLOCK_PX;
  const colorVar =
    block.kind === 'aufgabe' || block.kind === 'lernen' ? colorVarValue(block.colorVar) : null;

  const style: CSSProperties = {
    top: placement.top,
    height: placement.height,
    left: placement.left,
    width: placement.width,
    zIndex: placement.zIndex,
    ...(colorVar ? ({ '--block-color': colorVar } as CSSProperties) : {}),
  };

  const className = [
    'cal-block',
    `cal-block--${block.kind}`,
    nested && 'cal-block--nested',
    short && 'cal-block--short',
    compact && 'cal-block--compact',
    done && 'cal-block--done',
    selected && 'cal-block--selected',
    source && 'cal-block--source',
  ]
    .filter(Boolean)
    .join(' ');

  const isTask = block.kind === 'aufgabe' || block.kind === 'lernen';
  const isPackage = block.packageId !== undefined;
  const label = `${isPackage ? 'Paket ' : ''}${block.title}, ${dayName} ${start} bis ${end}${isTask ? `, ${status}` : ''}${nested ? ', im Hort' : ''}`;

  if (block.kind === 'hort') {
    // Beschriftung als senkrechter Streifen links: bleibt sichtbar, auch wenn
    // eingerückte Aufgaben direkt zu Hortbeginn liegen.
    return (
      <button
        type="button"
        className={className}
        style={style}
        data-block-id={block.id}
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          onTap?.(block.id);
        }}
      >
        <span className="cal-block__hort-strip" aria-hidden="true">
          <span className="cal-block__symbol">{KIND_SYMBOL.hort}</span>
          <span className="cal-block__hort-text">
            <span className="cal-block__title">{block.title}</span> <span className="cal-block__time">{`${start}–${end}`}</span>
          </span>
        </span>
      </button>
    );
  }

  if (isPackage) {
    // Paket: Status vom Paket als scharfes Symbol + Text (nie nur Farbe). Kurze Blöcke
    // zeigen nur das Symbol, der Text steht im aria-label und im Sheet.
    return (
      <button
        type="button"
        className={`${className} cal-block--package cal-block--status-${status}`}
        style={style}
        data-block-id={block.id}
        data-package-id={block.packageId}
        data-status={status}
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          onTap?.(block.id);
        }}
      >
        <span className="cal-block__row">
          {!done && <StatusMark status={status} size={short ? 16 : 18} className="cal-block__mark" />}
          <span className="cal-block__title">{block.title}</span>
        </span>
        <span className="cal-block__time" aria-hidden="true">{`${start}–${end}`}</span>
        {!short && !compact && (
          <span className="cal-block__state" aria-hidden="true">
            {status}
          </span>
        )}
        {done && (
          <span className="cal-block__done" aria-hidden="true">
            <AnimatedCheck checked size={short ? 20 : 24} animate={block.animateDone === true} />
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={className}
      style={style}
      data-block-id={block.id}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onTap?.(block.id);
      }}
    >
      <span className="cal-block__row">
        <span className="cal-block__symbol" aria-hidden="true">{block.symbol ?? KIND_SYMBOL[block.kind]}</span>
        <span className="cal-block__title">{block.title}</span>
        {status === 'angefangen' && (
          <span className="cal-block__status" aria-hidden="true">◐</span>
        )}
      </span>
      <span className="cal-block__time" aria-hidden="true">{`${start}–${end}`}</span>
      {done && (
        <span className="cal-block__check" aria-hidden="true">✓</span>
      )}
    </button>
  );
}
