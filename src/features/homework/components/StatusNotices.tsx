import '../../../styles/homework.css';
import { StatusMark } from './StatusMark';
import type { PackageStatus } from './types';

export interface ProgressLineProps {
  text: string;
  /** Symbol vor dem Text, z. B. "◐". Der Text trägt die Bedeutung. */
  symbol?: string;
  /** Statt symbol: scharfes SVG-Symbol (○/◐/✓). */
  status?: PackageStatus;
  className?: string;
}

/** Sachliche Fortschrittszeile, z. B. „2 von 4 Paketen geschafft“. */
export function ProgressLine({ text, symbol, status, className }: ProgressLineProps) {
  return (
    <p className={className ? `hw-progress ${className}` : 'hw-progress'}>
      <span className="hw-progress__symbol" aria-hidden="true">
        {status ? <StatusMark status={status} size={20} /> : symbol}
      </span>
      <span>{text}</span>
    </p>
  );
}

export interface ConflictNoticeProps {
  /** Zusatz nach dem Grundsatz, z. B. „Die Seiten wurden neu angegeben.“ */
  detail?: string;
  onAccept: () => void;
  /** Die eigene Planung bleibt unverändert. */
  onKeep: () => void;
}

/** Hinweis auf eine Änderung der Aufgabe. Das Kind entscheidet. */
export function ConflictNotice({ detail, onAccept, onKeep }: ConflictNoticeProps) {
  return (
    <section className="hw-conflict" role="group" aria-label="Änderung zu dieser Aufgabe">
      <p className="hw-conflict__text">
        <span aria-hidden="true">↻ </span>
        Zu dieser Aufgabe gibt es eine Änderung.{detail ? ` ${detail}` : ''}
      </p>
      <div className="hw-conflict__actions">
        <button type="button" className="hw-btn hw-btn--primary" onClick={onAccept}>
          Übernehmen
        </button>
        <button type="button" className="hw-btn" onClick={onKeep}>
          Meins behalten
        </button>
      </div>
    </section>
  );
}

export interface EmptyStateProps {
  text?: string;
}

export const EMPTY_STATE_TEXT = 'Gerade keine Aufgaben. Wenn dein Wochenplan da ist, erscheint er hier.';

/** Leerer Zustand ohne Druck. */
export function EmptyState({ text = EMPTY_STATE_TEXT }: EmptyStateProps) {
  return (
    <div className="hw-empty" role="status">
      <p>{text}</p>
    </div>
  );
}
