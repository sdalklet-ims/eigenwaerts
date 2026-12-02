import '../../../styles/homework.css';
import { subjectStyle } from './subjectColor';
import type { PackageStatus, PackageView } from './types';

const STATUS_SYMBOL: Readonly<Record<PackageStatus, string>> = {
  offen: '○',
  angefangen: '◐',
  geschafft: '✓',
};

const STATUS_TEXT: Readonly<Record<PackageStatus, string>> = {
  offen: 'offen',
  angefangen: 'angefangen',
  geschafft: 'geschafft',
};

export interface PackageChipProps {
  pkg: PackageView;
  /** Nur nötig, wenn der Chip außerhalb einer TaskCard steht. Sonst erbt er --subject-color. */
  subjectColorVar?: string;
  onOpen: (packageId: string) => void;
}

/** Paket als flächige Karte in Fachfarbe. Symbol und Text tragen den Status, nicht die Farbe allein. */
export function PackageChip({ pkg, subjectColorVar, onOpen }: PackageChipProps) {
  const time = pkg.plannedMinutes === null ? 'Zeit schätzen' : `${pkg.plannedMinutes} Min`;
  const scheduled = pkg.scheduledLabel ? `Eingeplant: ${pkg.scheduledLabel}` : null;
  const ariaLabel = [pkg.label, time, STATUS_TEXT[pkg.status], scheduled]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      className={`hw-package hw-package--${pkg.status}`}
      style={subjectColorVar ? subjectStyle(subjectColorVar) : undefined}
      data-package-id={pkg.id}
      aria-label={ariaLabel}
      onClick={() => onOpen(pkg.id)}
    >
      <span className="hw-package__label">{pkg.label}</span>
      <span className="hw-package__meta" aria-hidden="true">
        <span>{time}</span>
        <span className="hw-package__status">
          {STATUS_SYMBOL[pkg.status]} {STATUS_TEXT[pkg.status]}
        </span>
      </span>
      {scheduled && <span className="hw-package__scheduled" aria-hidden="true">{scheduled}</span>}
    </button>
  );
}
