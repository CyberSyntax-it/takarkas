import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './index.css';
import App from './App.jsx';
import { AppProvider } from './state/store.jsx';
import { daftarServiceWorker } from './lib/pwa.js';
import { siapkanAudio } from './lib/sound.js';
import ErrorBoundary from './components/ErrorBoundary.jsx';

/**
 * Verifikasi angka tabular: bila "111111" dan "000000" tidak sama lebar pada elemen .num,
 * font utama tidak mendukung tnum -> pakai font sistem untuk nominal.
 */
function cekAngkaTabular() {
  try {
    const ukur = (t) => {
      const s = document.createElement('span');
      s.className = 'num';
      s.style.cssText = 'position:absolute;visibility:hidden;font-size:40px';
      s.textContent = t;
      document.body.appendChild(s);
      const w = s.getBoundingClientRect().width;
      s.remove();
      return w;
    };
    if (Math.abs(ukur('111111') - ukur('000000')) > 0.5) document.documentElement.classList.add('num-fallback');
  } catch { /* abaikan */ }
}
(document.fonts?.ready || Promise.resolve()).then(cekAngkaTabular);

daftarServiceWorker();
siapkanAudio();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <AppProvider>
        <App />
      </AppProvider>
    </ErrorBoundary>
  </StrictMode>,
);
