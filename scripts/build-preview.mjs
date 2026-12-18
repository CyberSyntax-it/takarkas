// Membangun pratinjau satu-file (HTML) tanpa internet: esbuild + Tailwind v4 compile API.
// Pemakaian: node scripts/build-preview.mjs <folder node_modules>
// Proyek sesungguhnya dibangun dengan `npm run build` (Vite); skrip ini hanya untuk pratinjau.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NM = resolve(process.argv[2] || '/opt/npm-tools/node_modules');
const require = createRequire(join(NM, 'x.js'));
const esbuild = require('esbuild');
const { compile } = require('tailwindcss');

// 1) JavaScript
const shim = (p) => join(ROOT, 'preview-shims', p);
const r = await esbuild.build({
  entryPoints: [join(ROOT, 'src/main.jsx')],
  bundle: true, write: false, minify: true, format: 'iife', target: 'es2020',
  jsx: 'automatic', nodePaths: [NM], legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.env.PREVIEW': 'true', 'import.meta.env.BASE_URL': '"./"' },
  plugins: [{
    name: 'pratinjau',
    setup(b) {
      b.onResolve({ filter: /^lucide-react$/ }, () => ({ path: shim('lucide-react.js') }));
      b.onResolve({ filter: /^recharts$/ }, () => ({ path: shim('recharts.jsx') }));
      b.onResolve({ filter: /^@fontsource\// }, () => ({ path: shim('empty.css') }));
      b.onResolve({ filter: /\.css$/ }, () => ({ path: shim('empty.css') }));
      b.onLoad({ filter: /empty\.css$/ }, () => ({ contents: '', loader: 'js' }));
    },
  }],
});
const js = r.outputFiles[0].text;

// 2) CSS: kumpulkan kandidat kelas dari sumber, lalu compile Tailwind.
const files = [];
const jalan = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? jalan(p) : /\.(jsx?|html)$/.test(f) && files.push(p); } };
jalan(join(ROOT, 'src'));
const kandidat = new Set();
for (const f of files) for (const t of readFileSync(f, 'utf8').split(/[\s"'`{}<>;]+/)) if (t && t.length < 120) kandidat.add(t);
const cssSrc = readFileSync(join(ROOT, 'src/index.css'), 'utf8');
const compiler = await compile(cssSrc, {
  base: ROOT,
  loadStylesheet: async (id, base) => {
    const name = id === 'tailwindcss' ? 'index.css' : id.replace(/^tailwindcss\//, '');
    const path = join(NM, 'tailwindcss', name.endsWith('.css') ? name : `${name}.css`);
    return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
  },
});
const css = compiler.build([...kandidat]);

// 3) HTML satu file
const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#047857">
<title>TakarKas</title>
<meta name="claude:search" content="TakarKas adalah aplikasi kasir (POS) dan kalkulator HPP untuk warung kopi dan UMKM kuliner. Pengguna mencatat penjualan offline dan pesanan GoFood, GrabFood, ShopeeFood, menghitung modal per porsi, melihat untung bersih, menu andalan, dan menutup kasir. Tampilan putih hangat dengan aksen hijau emerald, bergaya aplikasi kasir dan e-wallet.">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>`;
mkdirSync(join(ROOT, 'preview-build'), { recursive: true });
writeFileSync(join(ROOT, 'preview-build/takarkas.html'), html);
console.log(`OK  js ${(js.length / 1024).toFixed(0)} KB  css ${(css.length / 1024).toFixed(0)} KB  kandidat ${kandidat.size}`);
