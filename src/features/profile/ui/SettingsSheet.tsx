// „Einstellungen“: Tageszeiten (15-Min-Raster) und Standard-Paketlaenge (= Dauer neuer
// Lernzeiten). Gepruefte Speicherung ueber updateSettings; danach liest der Kalender neu.

import { useState } from 'react';
import { minutesToTime, parseTimeOfDay } from '../../calendar/logic';
import { useWeekCalendar } from '../../calendar/useWeekCalendar';
import { Sheet } from '../../calendar/ui/Sheet';
import { TimeStepper } from '../../calendar/ui/controls';
import { MAX_PACKAGE_MINUTES, MIN_PACKAGE_MINUTES, type SettingsField } from '../logic';
import { useProfile } from '../useProfile';

const PACKAGE_CHOICES: number[] = [];
for (let m = MIN_PACKAGE_MINUTES; m <= MAX_PACKAGE_MINUTES; m += 15) PACKAGE_CHOICES.push(m);

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { state, store } = useProfile();
  const { controller } = useWeekCalendar();
  const s = state.settings;
  const [start, setStart] = useState(parseTimeOfDay(s.dayStart) ?? 7 * 60);
  const [end, setEnd] = useState(parseTimeOfDay(s.dayEnd) ?? 20 * 60);
  const [minutes, setMinutes] = useState(s.defaultPackageMinutes);
  const [error, setError] = useState<{ field: SettingsField | null; message: string } | null>(null);
  const [saved, setSaved] = useState(false);

  const touch = () => {
    setSaved(false);
    setError(null);
  };

  const save = async () => {
    const r = await store.updateSettings({ dayStart: minutesToTime(start), dayEnd: minutesToTime(end), defaultPackageMinutes: minutes });
    if (!r.ok) {
      setError({ field: r.field, message: r.message });
      return;
    }
    await controller.reloadSettings();
    setSaved(true);
  };

  return (
    <Sheet name="einstellungen" title="⚙️ Einstellungen" onClose={onClose}>
      <p className="sheet__text">Hier legst du fest, welche Zeiten dein Wochenplan zeigt. Das kannst du jederzeit ändern.</p>
      <h3 className="onb-subhead">Mein Tag</h3>
      <div className="sheet__pair">
        <TimeStepper
          name="tag-beginn"
          label="Der Tag beginnt um"
          minutes={start}
          min={5 * 60}
          max={14 * 60}
          onChange={(m) => {
            setStart(m);
            touch();
          }}
        />
        <TimeStepper
          name="tag-ende"
          label="Der Tag endet um"
          minutes={end}
          min={9 * 60}
          max={23 * 60}
          onChange={(m) => {
            setEnd(m);
            touch();
          }}
        />
      </div>
      <fieldset className="field">
        <legend className="field__label">So lange dauert eine neue Lernzeit</legend>
        <div className="me-minutes">
          {PACKAGE_CHOICES.map((m) => (
            <button
              key={m}
              type="button"
              className="toggle2__btn"
              aria-pressed={m === minutes}
              data-minutes={m}
              onClick={() => {
                setMinutes(m);
                touch();
              }}
            >
              {m} Min
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="sheet__message sheet__message--shown" role="alert" data-field={error.field ?? ''}>
          {error.message}
        </p>
      )}
      {saved && (
        <p className="sheet__intro" role="status">
          ✓ Gespeichert. Dein Wochenplan zeigt jetzt {minutesToTime(start)} bis {minutesToTime(end)} Uhr.
        </p>
      )}
      <div className="sheet__actions">
        <button type="button" className="btn" data-action="close" onClick={onClose}>
          Schließen
        </button>
        <button type="button" className="btn btn--primary" data-action="save" onClick={() => void save()}>
          Speichern
        </button>
      </div>
    </Sheet>
  );
}
