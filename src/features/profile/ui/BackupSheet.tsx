// „Datensicherung“ (Produktkonzept §5): Sicherung speichern (Datei), Sicherung zurueckholen
// (Vorpruefung, klare Rueckfrage, dann importAll und Neuaufbau der App) und – nur mit
// zweistufiger Bestaetigung – alle Daten auf diesem Geraet loeschen.
// Freundlich, ohne Angst zu machen. Nichts verlaesst das Geraet ausser der Datei selbst.

import { useRef, useState } from 'react';
import { backupToJson, exportAll, importAll, validateBackup, type BackupFile } from '../../../storage';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { parseJson } from '../../../utils/validation';
import { localIsoDate } from '../../calendar/state/controller';
import { Sheet } from '../../calendar/ui/Sheet';
import { BACKUP_TEXTS, DELETE_TEXTS } from '../logic';
import { deleteAllData } from '../services';
import { useProfile } from '../useProfile';
import { backupFileName, saveBackupFile } from './backupFile';
import { formatLongDateTime } from './format';

export const BACKUP_UI_TEXTS = {
  never: 'Du hast hier noch keine Sicherung gespeichert.',
  last: (date: string) => `Zuletzt gesichert am ${date}.`,
  notABackup: 'Diese Datei kann ich nicht zurückholen. Ist es wirklich eine Sicherung von eigenwärts.?',
  readError: 'Die Datei konnte nicht gelesen werden. Probier es bitte noch einmal.',
  confirmTitle: 'Sicherung zurückholen?',
  confirmFrom: (date: string) => `Die Sicherung ist vom ${date}.`,
  confirmReplace: 'Alles, was jetzt auf diesem iPad gespeichert ist, wird durch den Stand aus der Datei ersetzt.',
  confirmAdvice: 'Am besten speicherst du vorher eine Sicherung vom jetzigen Stand.',
  confirmYes: 'Ja, zurückholen',
  saveFirst: 'Erst jetzigen Stand sichern',
  cancel: 'Lieber nicht',
  restarting: 'Einen Moment, eigenwärts. startet neu …',
  deleteButton: 'Alle Daten auf diesem iPad löschen',
  deleteNext: 'Weiter',
  deleteTypeLabel: 'Wenn du ganz sicher bist, schreib hier das Wort „löschen“.',
  deleteWord: 'löschen',
  cancelledShare: 'Die Sicherung wurde nicht gespeichert. Du kannst es jederzeit noch einmal versuchen.',
} as const;

type Step = null | { type: 'confirm-import'; backup: BackupFile } | { type: 'delete-1' } | { type: 'delete-2' };

export function BackupSheet({ onClose, restoreOnly = false }: { onClose: () => void; /** Nur Zurueckholen (z. B. vor der Kennenlernreise auf einem neuen iPad). */ restoreOnly?: boolean }) {
  const db = useDatabase();
  const { state, store } = useProfile();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(null);
  const [message, setMessage] = useState<{ text: string; detail?: string; kind: 'ok' | 'problem' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [word, setWord] = useState('');
  const last = state.settings.lastBackupAt;

  const restart = () => {
    setMessage({ text: BACKUP_UI_TEXTS.restarting, kind: 'ok' });
    // Alles neu aufbauen (Kalender, Aufgaben, Profil lesen den neuen Stand).
    window.setTimeout(() => window.location.reload(), 600);
  };

  const exportNow = async () => {
    setBusy(true);
    try {
      const json = backupToJson(await exportAll(db));
      const outcome = await saveBackupFile(json, backupFileName(localIsoDate()));
      if (outcome === 'cancelled') {
        setMessage({ text: BACKUP_UI_TEXTS.cancelledShare, kind: 'problem' });
      } else {
        await store.markBackupDone();
        setMessage({ text: BACKUP_TEXTS.exportDone, kind: 'ok' });
      }
    } catch {
      setMessage({ text: 'Die Sicherung konnte gerade nicht gespeichert werden. Versuch es bitte gleich noch einmal.', kind: 'problem' });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    setMessage(null);
    let text: string;
    try {
      text = await file.text();
    } catch {
      setMessage({ text: BACKUP_UI_TEXTS.readError, kind: 'problem' });
      return;
    }
    const parsed = parseJson(text);
    if (!parsed.ok) {
      setMessage({ text: BACKUP_UI_TEXTS.notABackup, detail: parsed.error.message, kind: 'problem' });
      return;
    }
    const checked = validateBackup(parsed.value);
    if (!checked.ok) {
      setMessage({ text: BACKUP_UI_TEXTS.notABackup, detail: checked.errors[0]?.message, kind: 'problem' });
      return;
    }
    setStep({ type: 'confirm-import', backup: checked.backup });
  };

  const restore = async (backup: BackupFile) => {
    setBusy(true);
    const r = await importAll(db, backup);
    setBusy(false);
    setStep(null);
    if (!r.ok) {
      setMessage({ text: BACKUP_UI_TEXTS.notABackup, detail: r.errors[0]?.message, kind: 'problem' });
      return;
    }
    setMessage({ text: BACKUP_TEXTS.importDone, kind: 'ok' });
    restart();
  };

  const deleteAll = async () => {
    setBusy(true);
    const r = await deleteAllData(db);
    setBusy(false);
    setStep(null);
    if (!r.ok) {
      setMessage({ text: r.message, kind: 'problem' });
      return;
    }
    restart();
  };

  return (
    <>
    <Sheet name="sicherung" title={`💾 ${BACKUP_TEXTS.title}`} onClose={onClose}>
      <p className="sheet__text">{BACKUP_TEXTS.localOnly}</p>
      <p className="sheet__text">{BACKUP_TEXTS.mayBeLost}</p>
      <p className="sheet__text">{BACKUP_TEXTS.recommendation}</p>
      {!restoreOnly && (
        <p className="sheet__intro" data-last-backup="">
          {last ? BACKUP_UI_TEXTS.last(formatLongDateTime(last)) : BACKUP_UI_TEXTS.never}
        </p>
      )}

      <div className="me-backup-actions">
        {!restoreOnly && (
          <>
            <button type="button" className="btn btn--primary me-wide" data-action="export" disabled={busy} onClick={() => void exportNow()}>
              <span aria-hidden="true">💾</span> {BACKUP_TEXTS.exportButton}
            </button>
            <p className="sheet__hint-note">{BACKUP_TEXTS.howTo} {BACKUP_TEXTS.profileImageNote}</p>
          </>
        )}
        <button type="button" className="btn me-wide" data-action="import" disabled={busy} onClick={() => fileInput.current?.click()}>
          <span aria-hidden="true">📂</span> {BACKUP_TEXTS.importButton}
        </button>
        <p className="sheet__hint-note">{BACKUP_TEXTS.importWarning}</p>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          data-backup-input=""
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void onFile(file);
          }}
        />
      </div>

      {message && (
        <div className={`sheet__message sheet__message--shown${message.kind === 'ok' ? ' me-message--ok' : ''}`} role="status" data-backup-message="">
          <p className="me-notice__text">{message.text}</p>
          {message.detail && <p className="sheet__hint-note">{message.detail}</p>}
        </div>
      )}

      {!restoreOnly && (
      <div className="me-danger">
        <button type="button" className="btn btn--quiet" data-action="delete-all" disabled={busy} onClick={() => setStep({ type: 'delete-1' })}>
          <span aria-hidden="true">🗑️</span> {BACKUP_UI_TEXTS.deleteButton}
        </button>
      </div>
      )}

      <div className="sheet__actions">
        <span />
        <button type="button" className="btn btn--primary" data-action="close" onClick={onClose}>
          Fertig
        </button>
      </div>
    </Sheet>

      {step?.type === 'confirm-import' && (
        <Sheet name="sicherung-zurueck" variant="dialog" title={BACKUP_UI_TEXTS.confirmTitle} onClose={() => setStep(null)}>
          <p className="sheet__text">{BACKUP_UI_TEXTS.confirmFrom(formatLongDateTime(step.backup.exportedAt))}</p>
          <p className="sheet__intro me-warning">{BACKUP_UI_TEXTS.confirmReplace}</p>
          <p className="sheet__text">{BACKUP_UI_TEXTS.confirmAdvice}</p>
          <div className="sheet__actions sheet__actions--stack">
            <button type="button" className="btn" data-action="save-first" disabled={busy} onClick={() => void exportNow()}>
              <span aria-hidden="true">💾</span> {BACKUP_UI_TEXTS.saveFirst}
            </button>
            <button type="button" className="btn btn--primary" data-action="confirm-import" disabled={busy} onClick={() => void restore(step.backup)}>
              {BACKUP_UI_TEXTS.confirmYes}
            </button>
            <button type="button" className="btn" data-action="cancel" onClick={() => setStep(null)}>
              {BACKUP_UI_TEXTS.cancel}
            </button>
          </div>
        </Sheet>
      )}

      {step?.type === 'delete-1' && (
        <Sheet name="loeschen-1" variant="dialog" title={DELETE_TEXTS.title} onClose={() => setStep(null)}>
          <p className="sheet__text">{DELETE_TEXTS.body}</p>
          <p className="sheet__text">{BACKUP_UI_TEXTS.confirmAdvice}</p>
          <div className="sheet__actions sheet__actions--stack">
            <button type="button" className="btn" data-action="save-first" disabled={busy} onClick={() => void exportNow()}>
              <span aria-hidden="true">💾</span> {BACKUP_UI_TEXTS.saveFirst}
            </button>
            <button
              type="button"
              className="btn"
              data-action="delete-next"
              onClick={() => {
                setWord('');
                setStep({ type: 'delete-2' });
              }}
            >
              {BACKUP_UI_TEXTS.deleteNext}
            </button>
            <button type="button" className="btn btn--primary" data-action="cancel" onClick={() => setStep(null)}>
              {DELETE_TEXTS.cancel}
            </button>
          </div>
        </Sheet>
      )}

      {step?.type === 'delete-2' && (
        <Sheet name="loeschen-2" variant="dialog" title={DELETE_TEXTS.title} onClose={() => setStep(null)}>
          <label className="field">
            <span className="field__label">{BACKUP_UI_TEXTS.deleteTypeLabel}</span>
            <input
              className="field__input"
              type="text"
              value={word}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-delete-word=""
              onChange={(e) => setWord(e.target.value)}
            />
          </label>
          <div className="sheet__actions sheet__actions--stack">
            <button
              type="button"
              className="btn me-btn--danger"
              data-action="delete-confirm"
              disabled={busy || word.trim().toLocaleLowerCase('de') !== BACKUP_UI_TEXTS.deleteWord}
              onClick={() => void deleteAll()}
            >
              {DELETE_TEXTS.confirm}
            </button>
            <button type="button" className="btn btn--primary" data-action="cancel" onClick={() => setStep(null)}>
              {DELETE_TEXTS.cancel}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
