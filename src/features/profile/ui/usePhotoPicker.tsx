// Unsichtbare Dateiauswahl fuer das Profilbild (auf dem iPad: Fotos, Kamera oder Dateien).
// Bewusst ohne `capture`, damit das Kind waehlen kann und nicht sofort die Kamera aufgeht.

import { useRef, useState, type ReactNode } from 'react';
import { fileToAvatarDataUrl } from './photo';

export function usePhotoPicker(onPicked: (dataUrl: string) => void): {
  open: () => void;
  input: ReactNode;
  busy: boolean;
  error: string | null;
  clearError: () => void;
} {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = useRef(onPicked);
  picked.current = onPicked;

  const input = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="visually-hidden"
      tabIndex={-1}
      aria-hidden="true"
      data-photo-input=""
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        setError(null);
        const r = await fileToAvatarDataUrl(file);
        setBusy(false);
        if (r.ok) picked.current(r.value);
        else setError(r.message);
      }}
    />
  );
  return { open: () => ref.current?.click(), input, busy, error, clearError: () => setError(null) };
}
