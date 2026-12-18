import { useCallback, useEffect, useState } from 'react';

let tundaPrompt = null;
const pendengar = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    tundaPrompt = e;
    pendengar.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => { tundaPrompt = null; pendengar.forEach((f) => f()); });
}

const iOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
const sudahStandalone = () => {
  try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch { return false; }
};

/** Tombol "Pasang di layar utama". */
export function useInstall() {
  const [, paksa] = useState(0);
  useEffect(() => {
    const f = () => paksa((n) => n + 1);
    pendengar.add(f);
    return () => pendengar.delete(f);
  }, []);
  const pasang = useCallback(async () => {
    if (!tundaPrompt) return false;
    try { tundaPrompt.prompt(); await tundaPrompt.userChoice; } catch { /* dibatalkan */ }
    tundaPrompt = null;
    pendengar.forEach((f) => f());
    return true;
  }, []);
  return { bisa: !!tundaPrompt, pasang, petunjukIOS: iOS() && !sudahStandalone(), terpasang: sudahStandalone() };
}

/** Service worker: hanya men-cache aset statis (lihat public/sw.js). */
export function daftarServiceWorker() {
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    if (import.meta.env?.DEV || import.meta.env?.PREVIEW) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env?.BASE_URL || './'}sw.js`).catch(() => { /* mis. di dalam iframe/pratinjau */ });
    });
  } catch { /* tidak didukung */ }
}
