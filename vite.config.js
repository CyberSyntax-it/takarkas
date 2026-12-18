import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// CSP cadangan lewat <meta> hanya di build produksi (di mode dev, Vite butuh skrip/gaya inline untuk HMR).
// Header utama tetap dipasang lewat hosting: lihat public/_headers dan vercel.json.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
const cspMeta = {
  name: 'takarkas-csp-meta',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
};

export default defineConfig({
  base: '/takarkas/',
  plugins: [react(), tailwindcss(), cspMeta],
  build: { target: 'es2020', sourcemap: false },
  esbuild: { pure: ['console.debug'], drop: ['debugger'] },
  test: { include: ['tests/**/*.test.js'], environment: 'node' },
});
