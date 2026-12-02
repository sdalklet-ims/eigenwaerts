// Sicherungsdatei speichern: auf dem iPad bevorzugt ueber das Teilen-Menue (navigator.share mit
// Datei, z. B. „In Dateien sichern“), sonst als Download (Blob + <a download>).
// Die Datei bleibt beim Kind/der Familie – nichts wird ins Internet geschickt.

import type { IsoDate } from '../../../types';

/** eigenwaerts-sicherung-JJJJ-MM-TT.json */
export function backupFileName(today: IsoDate): string {
  return `eigenwaerts-sicherung-${today}.json`;
}

export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled';

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari braucht die URL noch einen Moment nach dem Klick.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Teilen-Menue nur, wenn das Geraet Dateien teilen kann (iPad-Safari); sonst Download. */
export async function saveBackupFile(json: string, name: string): Promise<SaveOutcome> {
  const blob = new Blob([json], { type: 'application/json' });
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && typeof File === 'function') {
    const file = new File([blob], name, { type: 'application/json' });
    let canShare = false;
    try {
      canShare = nav.canShare({ files: [file] });
    } catch {
      canShare = false;
    }
    if (canShare) {
      try {
        await nav.share({ files: [file], title: 'eigenwärts. Sicherung' });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
        // anderer Fehler (z. B. fehlende Nutzergeste): Download als Rueckfall
      }
    }
  }
  download(blob, name);
  return 'downloaded';
}
