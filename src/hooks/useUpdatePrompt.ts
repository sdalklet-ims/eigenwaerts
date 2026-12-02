import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

// Sichere Aktualisierung: neue Version wird angeboten, nie still mitten in der Nutzung geladen.
export function useUpdatePrompt() {
  const [updateReady, setUpdateReady] = useState(false);
  const update = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    update.current = registerSW({ onNeedRefresh: () => setUpdateReady(true) });
  }, []);

  return {
    updateReady,
    applyUpdate: () => void update.current?.(true),
    dismiss: () => setUpdateReady(false),
  };
}
