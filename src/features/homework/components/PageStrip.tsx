import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import '../../../styles/homework.css';
import { ScissorIcon } from './ScissorIcon';

/** Dauer der einmaligen Schnitt- bzw. Zusammenfüge-Bewegung (ms). */
const MOTION_MS = 360;

export interface PageStripProps {
  /** Seiten der Aufgabe. Werden sortiert, Dubletten entfernt; Lücken (1, 2, 5) bleiben. */
  pages: readonly number[];
  /** Seiten, nach denen bereits geschnitten ist. */
  cutsAfter: readonly number[];
  onCut: (afterPage: number) => void;
  onJoin: (afterPage: number) => void;
  /** Gesperrte Trennstellen mit freundlichem Grund. Schlüssel = Seite vor der Trennstelle. */
  disabledAfter?: Readonly<Record<number, string>>;
}

type Motion = { after: number; kind: 'cut' | 'join' };

/** Seiten als Reihe mit tippbaren Trennstellen („Schere“). */
export function PageStrip({ pages, cutsAfter, onCut, onJoin, disabledAfter = {} }: PageStripProps) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);

  // Einmalige Bewegung nur bei einer Änderung von cutsAfter; danach nur der Zustand.
  const [motion, setMotion] = useState<Motion | null>(null);
  const previousCuts = useRef<readonly number[]>(cutsAfter);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const before = previousCuts.current;
    previousCuts.current = cutsAfter;
    const added = cutsAfter.find((after) => !before.includes(after));
    const removed = before.find((after) => !cutsAfter.includes(after));
    let next: Motion | null = null;
    if (added !== undefined) next = { after: added, kind: 'cut' };
    else if (removed !== undefined) next = { after: removed, kind: 'join' };
    if (next === null) return;
    window.clearTimeout(timer.current);
    setMotion(next);
    timer.current = window.setTimeout(() => setMotion(null), MOTION_MS);
  }, [cutsAfter]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (sorted.length === 0) {
    return (
      <p className="page-strip-empty">Zu dieser Aufgabe gibt es keine Seiten. Sie bleibt ein Paket.</p>
    );
  }

  const items: ReactNode[] = [];
  const reasons: string[] = [];

  sorted.forEach((page, index) => {
    items.push(
      <span key={`page-${page}`} className="page-strip__page">
        <span aria-hidden="true">S. {page}</span>
        <span className="visually-hidden">Seite {page}</span>
      </span>,
    );

    const next = sorted[index + 1];
    if (next === undefined) return;

    const cut = cutsAfter.includes(page);
    const reason = disabledAfter[page];
    const locked = reason !== undefined;
    if (reason !== undefined && !reasons.includes(reason)) reasons.push(reason);

    const moving = motion !== null && motion.after === page ? motion.kind : null;
    // Lücke im Plan (z. B. 2 → 5): sichtbar machen, damit niemand Seiten 3–4 sucht.
    const jump = next !== page + 1;
    const classes = [
      'page-strip__zone',
      cut && 'page-strip__zone--cut',
      jump && 'page-strip__zone--jump',
      locked && 'page-strip__zone--locked',
      moving === 'cut' && 'page-strip__zone--snip',
      moving === 'join' && 'page-strip__zone--stitch',
    ]
      .filter(Boolean)
      .join(' ');

    const caption = locked ? 'gesperrt' : cut ? 'zusammenfügen' : 'schneiden';
    const action = cut
      ? `Seiten ${page} und ${next} wieder zusammenfügen`
      : `Zwischen Seite ${page} und ${next} schneiden`;
    const label = locked ? `${action}, nicht möglich: ${reason}` : action;

    items.push(
      <button
        key={`zone-${page}`}
        type="button"
        className={classes}
        aria-label={label}
        aria-disabled={locked || undefined}
        data-after={page}
        onClick={() => {
          if (locked) return;
          if (cut) onJoin(page);
          else onCut(page);
        }}
      >
        {jump ? (
          <span className="page-strip__jump" aria-hidden="true">
            …
          </span>
        ) : null}
        <ScissorIcon size={32} />
        <span className="page-strip__caption" aria-hidden="true">
          {caption}
        </span>
      </button>,
    );
  });

  return (
    <div className="page-strip-wrap">
      <div className="page-strip" role="group" aria-label="Seiten zum Aufteilen">
        {items}
      </div>
      {reasons.map((text) => (
        <p key={text} className="page-strip__note">
          {text}
        </p>
      ))}
    </div>
  );
}
