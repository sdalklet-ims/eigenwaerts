// „Personalisierung“: Lieblingsfarbe (wirkt sofort als Akzent), Fachfarben, Faecher ergaenzen,
// ausblenden (archivieren) und zurueckholen. Loeschen nur, wenn nichts daran haengt –
// sonst die Meldung aus deleteSubject und das Angebot, das Fach auszublenden.

import { useCallback, useEffect, useState } from 'react';
import type { Id, Subject } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { Sheet } from '../../calendar/ui/Sheet';
import { AddSubjectField, ColorSwatches, PASTEL_COLOR_OPTIONS } from '../../onboarding/components';
import { subjectColorVar } from '../../homework/logic/subjects';
import { DEFAULT_ACCENT_COLOR, accentColorVar } from '../logic';
import { addSubject, archiveSubject, deleteSubject, listSubjects, restoreSubject, setSubjectColor } from '../services';
import { useProfile } from '../useProfile';

type Notice = { subjectId: Id | null; text: string; canArchive?: boolean };

export function PersonalizeSheet({ onClose }: { onClose: () => void }) {
  const db = useDatabase();
  const { state, store } = useProfile();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => setSubjects(await listSubjects(db, { includeArchived: true })), [db]);
  useEffect(() => {
    void load();
  }, [load]);

  const active = subjects.filter((s) => !s.archived);
  const archived = subjects.filter((s) => s.archived);
  const accent = state.settings.accentColor ? accentColorVar(state.settings) : DEFAULT_ACCENT_COLOR;

  const run = async (subjectId: Id | null, work: () => Promise<{ ok: boolean; message?: string }>) => {
    const r = await work();
    setNotice(r.ok ? null : { subjectId, text: r.message ?? '' });
    await load();
  };

  const remove = async (s: Subject) => {
    const r = await deleteSubject(db, s.id);
    if (r.ok) setNotice(null);
    else setNotice({ subjectId: s.id, text: r.message, canArchive: r.canArchive });
    await load();
  };

  return (
    <Sheet name="personalisierung" title="🎨 Personalisierung" onClose={onClose}>
      <p className="sheet__text">Das kannst du jederzeit ändern.</p>
      <h3 className="onb-subhead">Deine Lieblingsfarbe</h3>
      <ColorSwatches
        options={PASTEL_COLOR_OPTIONS}
        value={accent}
        groupLabel="Lieblingsfarbe"
        name="lieblingsfarbe"
        onChange={(color) => void store.updateSettings({ accentColor: color })}
      />

      <h3 className="onb-subhead">Deine Fächer</h3>
      {active.length === 0 && <p className="sheet__text">Noch keine Fächer. Du kannst unten eins ergänzen.</p>}
      <ul className="me-subjects">
        {active.map((s) => (
          <li key={s.id} className="me-subject" data-subject={s.name}>
            <div className="me-subject__head">
              <span className="me-subject__name" style={{ background: `var(${subjectColorVar(s.color)})` }}>
                {s.shortName ? <span className="me-subject__short">{s.shortName}</span> : null}
                {s.name}
              </span>
              <div className="me-subject__actions">
                <button type="button" className="btn" data-action="archive" onClick={() => void run(s.id, () => archiveSubject(db, s.id))}>
                  <span aria-hidden="true">📦</span> Ausblenden
                </button>
                <button type="button" className="btn btn--quiet" data-action="delete" onClick={() => void remove(s)}>
                  <span aria-hidden="true">🗑️</span> Löschen
                </button>
              </div>
            </div>
            <ColorSwatches
              compact
              options={PASTEL_COLOR_OPTIONS}
              value={subjectColorVar(s.color)}
              groupLabel={`Farbe für ${s.name}`}
              onChange={(color) => void run(s.id, () => setSubjectColor(db, s.id, color))}
            />
            {notice?.subjectId === s.id && (
              <div className="sheet__message sheet__message--shown" role="alert">
                <p className="me-notice__text">{notice.text}</p>
                {notice.canArchive && (
                  <button type="button" className="btn" onClick={() => void run(s.id, () => archiveSubject(db, s.id))}>
                    Ja, ausblenden
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <AddSubjectField label="Fach ergänzen" onAdd={(name) => void run(null, () => addSubject(db, name))} />
      {notice?.subjectId === null && (
        <p className="sheet__message sheet__message--shown" role="alert">
          {notice.text}
        </p>
      )}

      {archived.length > 0 && (
        <>
          <h3 className="onb-subhead">Ausgeblendet</h3>
          <p className="sheet__hint-note">Diese Fächer und alles, was dazugehört, bleiben gespeichert.</p>
          <ul className="me-subjects">
            {archived.map((s) => (
              <li key={s.id} className="me-subject me-subject--archived" data-subject={s.name}>
                <div className="me-subject__head">
                  <span className="me-subject__name">{s.name}</span>
                  <button type="button" className="btn" data-action="restore" onClick={() => void run(s.id, () => restoreSubject(db, s.id))}>
                    <span aria-hidden="true">↩️</span> Zurückholen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          Fertig
        </button>
      </div>
    </Sheet>
  );
}
