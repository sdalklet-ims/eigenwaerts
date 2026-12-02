// Alle Daten auf diesem Geraet loeschen (Tab „Ich“ → Datensicherung, nur nach zweistufiger
// Rueckfrage in der Oberflaeche). Eine Transaktion: entweder alles oder nichts.

import { STORE_NAMES, type EigenwaertsDatabase } from '../../../storage';
import { STORAGE_MESSAGE } from './profile';

export async function deleteAllData(db: EigenwaertsDatabase): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const tx = db.transaction(STORE_NAMES, 'readwrite');
    await Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).clear()));
    await tx.done;
    return { ok: true };
  } catch {
    return { ok: false, message: STORAGE_MESSAGE };
  }
}
