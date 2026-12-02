// Leiste „Noch einzuplanen“ im Tab „Woche“: Querformat rechts (einklappbar), Hochformat
// unten (ausklappbar). Pakete je Fach, Pflicht vor freiwillig. Lange druecken und ziehen
// legt ein Paket in den Kalender; Antippen oeffnet das Paket-Sheet (Tag/Uhrzeit waehlen).
// Phase 5: Lernpakete fuer Klassenarbeiten stehen davor in einer eigenen Gruppe „Für die
// Arbeit“ (je Arbeit mit Datum und Resttagen, wochenuebergreifend ab heute).

import { useId } from 'react';
import '../../../styles/homework.css';
import { StatusMark } from '../components/StatusMark';
import { subjectStyle } from '../components/subjectColor';
import { packageMinutes, type PackageItem } from '../logic';
import { packageLabel, taskTitle, type UnscheduledGroup } from '../state/view';

/** Lernpakete einer Klassenarbeit in der Leiste. */
export interface UnscheduledExamPanelGroup {
  key: string;
  /** Name der Arbeit, z. B. „Mathearbeit“. */
  title: string;
  /** „Fr 11. Dez · in 9 Tagen“ */
  when: string;
  colorVar: string;
  items: readonly { id: string; label: string; minutes: number | null; started: boolean }[];
}

export interface UnscheduledPanelProps {
  groups: readonly UnscheduledGroup[];
  count: number;
  /** Lernpakete fuer Klassenarbeiten (eigene Gruppe vor den Hausaufgaben). */
  examGroups?: readonly UnscheduledExamPanelGroup[];
  open: boolean;
  onToggle: () => void;
  onOpen: (packageId: string) => void;
  /** Paket, das gerade gezogen wird (bleibt blass in der Leiste). */
  draggingId?: string | null;
}

function Item({ item, onOpen, dragging }: { item: PackageItem; onOpen: (id: string) => void; dragging: boolean }) {
  const { pkg, assignment } = item;
  const minutes = packageMinutes(pkg);
  const time = minutes === null ? 'Zeit schätzen' : `${minutes} Min`;
  const label = packageLabel(pkg);
  const kind = pkg.required ? 'Pflicht' : 'freiwillig';
  return (
    <li>
      <button
        type="button"
        className={`unplanned__pkg${dragging ? ' unplanned__pkg--dragging' : ''}`}
        data-package-drag={pkg.id}
        data-package-id={pkg.id}
        aria-label={`${assignment.subject} ${label}, ${taskTitle(assignment)}, ${kind}, ${time}${pkg.status === 'angefangen' ? ', angefangen' : ''}. Lange drücken zum Ziehen, antippen zum Einplanen.`}
        onClick={() => onOpen(pkg.id)}
      >
        <span className="unplanned__pkg-top">
          {pkg.status === 'angefangen' && <StatusMark status="angefangen" size={18} />}
          <span className="unplanned__pkg-label">{label}</span>
        </span>
        <span className="unplanned__pkg-task">{taskTitle(assignment)}</span>
        <span className="unplanned__pkg-foot">
          <span className={`unplanned__pkg-time${minutes === null ? ' unplanned__pkg-time--todo' : ''}`}>
            <span aria-hidden="true">⏱ </span>
            {time}
          </span>
          <span className="unplanned__pkg-kind" aria-hidden="true">
            {pkg.required ? '! Pflicht' : '+ freiwillig'}
          </span>
        </span>
      </button>
    </li>
  );
}

function ExamItem({
  item,
  examTitle,
  onOpen,
  dragging,
}: {
  item: UnscheduledExamPanelGroup['items'][number];
  examTitle: string;
  onOpen: (id: string) => void;
  dragging: boolean;
}) {
  const time = item.minutes === null ? 'Zeit schätzen' : `${item.minutes} Min`;
  return (
    <li>
      <button
        type="button"
        className={`unplanned__pkg unplanned__pkg--exam${dragging ? ' unplanned__pkg--dragging' : ''}`}
        data-package-drag={item.id}
        data-package-id={item.id}
        data-exam-package=""
        aria-label={`Lernpaket ${item.label} für ${examTitle}, ${time}${item.started ? ', angefangen' : ''}. Lange drücken zum Ziehen, antippen zum Einplanen.`}
        onClick={() => onOpen(item.id)}
      >
        <span className="unplanned__pkg-top">
          {item.started && <StatusMark status="angefangen" size={18} />}
          <span className="unplanned__pkg-label">{item.label}</span>
        </span>
        <span className="unplanned__pkg-foot">
          <span className={`unplanned__pkg-time${item.minutes === null ? ' unplanned__pkg-time--todo' : ''}`}>
            <span aria-hidden="true">⏱ </span>
            {time}
          </span>
          <span className="unplanned__pkg-kind" aria-hidden="true">
            📝 Lernpaket
          </span>
        </span>
      </button>
    </li>
  );
}

export function UnscheduledPanel({ groups, count, examGroups = [], open, onToggle, onOpen, draggingId = null }: UnscheduledPanelProps) {
  const bodyId = useId();
  const examCount = examGroups.reduce((n, g) => n + g.items.length, 0);
  const total = count + examCount;
  return (
    <aside className={`unplanned${open ? ' unplanned--open' : ''}`} aria-label="Noch einzuplanen" data-unplanned="">
      <button type="button" className="unplanned__toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span aria-hidden="true">📋</span>
        <span className="unplanned__toggle-text">Noch einzuplanen</span>
        <span className="unplanned__count" aria-label={`${total} Pakete`}>
          {total}
        </span>
        <svg className="unplanned__chevron" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d="M7 4 L13 10 L7 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="unplanned__body" id={bodyId}>
          {total === 0 ? (
            <p className="unplanned__empty">Alle Pakete dieser Woche sind eingeplant.</p>
          ) : (
            <>
              <p className="unplanned__hint">Lange drücken und in den Kalender ziehen – oder antippen.</p>
              <div className="unplanned__groups">
                {examGroups.map((g) => (
                  <section
                    key={g.key}
                    className="unplanned__group unplanned__group--exam"
                    style={subjectStyle(g.colorVar)}
                    aria-label={`Für die Arbeit ${g.title}, ${g.when}`}
                    data-exam-group={g.key}
                  >
                    <p className="unplanned__examkind">
                      <span aria-hidden="true">📝</span> Für die Arbeit
                    </p>
                    <h3 className="unplanned__subject">{g.title}</h3>
                    <p className="unplanned__when">{g.when}</p>
                    <ul className="unplanned__list">
                      {g.items.map((item) => (
                        <ExamItem key={item.id} item={item} examTitle={g.title} onOpen={onOpen} dragging={draggingId === item.id} />
                      ))}
                    </ul>
                  </section>
                ))}
                {groups.map((g) => (
                  <section key={g.key} className="unplanned__group" style={subjectStyle(g.colorVar)} aria-label={g.subjectName}>
                    <h3 className="unplanned__subject">{g.subjectName}</h3>
                    {g.required.length > 0 && (
                      <>
                        <p className="unplanned__kind">
                          <span className="unplanned__kind-symbol" aria-hidden="true">!</span> Pflicht
                        </p>
                        <ul className="unplanned__list">
                          {g.required.map((item) => (
                            <Item key={item.pkg.id} item={item} onOpen={onOpen} dragging={draggingId === item.pkg.id} />
                          ))}
                        </ul>
                      </>
                    )}
                    {g.optional.length > 0 && (
                      <>
                        <p className="unplanned__kind">
                          <span className="unplanned__kind-symbol" aria-hidden="true">+</span> freiwillig
                        </p>
                        <ul className="unplanned__list">
                          {g.optional.map((item) => (
                            <Item key={item.pkg.id} item={item} onOpen={onOpen} dragging={draggingId === item.pkg.id} />
                          ))}
                        </ul>
                      </>
                    )}
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
