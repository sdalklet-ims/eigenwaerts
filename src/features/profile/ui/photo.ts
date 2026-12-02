// Eigenes Profilbild: Datei (Fotos/Kamera) lokal per Canvas auf hoechstens 256 px verkleinern
// und als JPEG-Data-URL pruefen. Das Bild verlaesst nie das Geraet (kein Upload, kein Netz).

import { AVATAR_IMAGE_MESSAGES, computeScaledSize, validateAvatarImage, type AvatarImageCheck } from '../logic';

export const AVATAR_MAX_PX = 256;
/** Groesser als das lohnt sich nicht zu oeffnen (iPad-Fotos sind meist 2–6 MB). */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export const PHOTO_MESSAGES = {
  ...AVATAR_IMAGE_MESSAGES,
  unreadable: 'Dieses Bild konnte ich nicht öffnen. Probier bitte ein anderes Foto.',
} as const;

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      // Fallback ueber <img> (z. B. aeltere Safari-Versionen)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Liest ein gewaehltes Foto ein, verkleinert es und liefert eine gepruefte Data-URL. Wirft nie. */
export async function fileToAvatarDataUrl(file: File | Blob): Promise<AvatarImageCheck> {
  if (!file.type.startsWith('image/')) return { ok: false, message: PHOTO_MESSAGES.type };
  if (file.size > MAX_SOURCE_BYTES) return { ok: false, message: PHOTO_MESSAGES.size };
  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    return { ok: false, message: PHOTO_MESSAGES.unreadable };
  }
  try {
    const size = computeScaledSize(decoded.width, decoded.height, AVATAR_MAX_PX);
    if (!size) return { ok: false, message: PHOTO_MESSAGES.unreadable };
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, message: PHOTO_MESSAGES.unreadable };
    // Weisser Grund, damit transparente PNGs als JPEG nicht schwarz werden.
    ctx.fillStyle = '#F8F6F0';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(decoded.source, 0, 0, size.width, size.height);
    let result: AvatarImageCheck = { ok: false, message: PHOTO_MESSAGES.size };
    for (const quality of [0.8, 0.6, 0.45]) {
      result = validateAvatarImage(canvas.toDataURL('image/jpeg', quality));
      if (result.ok || result.message !== PHOTO_MESSAGES.size) break;
    }
    return result;
  } catch {
    return { ok: false, message: PHOTO_MESSAGES.unreadable };
  } finally {
    decoded.release();
  }
}
