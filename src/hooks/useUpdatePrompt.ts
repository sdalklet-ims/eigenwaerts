import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { canShowUpdateNow, isEditingElement } from './updateGate';

// Sichere Aktualisierung: neue Version wird angeboten, nie still mitten in der Nutzung geladen.
// Der Hinweis wartet, solange ein Fenster offen ist, getippt oder gezogen wird (updateGate.ts).
// „Später“ blendet ihn fuer diese Sitzung aus; beim naechsten Start wird erneut gefragt.
export function useUpdatePrompt() {
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const update = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    update.current = registerSW({ onNeedRefresh: () => setPending(true) });
  }, []);

  useEffect(() => {
    if (!pending || visible) return;
    let pointers = 0;
    const down = () => (pointers += 1);
    const up = () => (pointers = Math.max(0, pointers - 1));
    const check = () => {
      const ok = canShowUpdateNow({
        dialogOpen: document.querySelector('dialog[open]') !== null,
        editing: isEditingElement(document.activeElement),
        pointerDown: pointers > 0,
      });
      if (ok) setVisible(true);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    const timer = window.setInterval(check, 1500);
    check();
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.clearInterval(timer);
    };
  }, [pending, visible]);

  return {
    updateReady: pending && visible,
    applyUpdate: () => void update.current?.(true),
    dismiss: () => {
      setPending(false);
      setVisible(false);
    },
  };
}
