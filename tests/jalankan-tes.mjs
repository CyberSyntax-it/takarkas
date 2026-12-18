// Jalankan tes tanpa Vitest (offline): bundel tiap file tes dengan esbuild, ganti 'vitest' dengan shim.
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const here = dirname(fileURLToPath(import.meta.url));
const NM = process.argv[2] || '/opt/npm-tools/node_modules';
const esbuild = createRequire(join(NM, 'x.js'))('esbuild');
const files = readdirSync(here).filter((f) => f.endsWith('.test.js'));
let gagal = 0;
for (const f of files) {
  const out = `/tmp/takarkas-${f}.mjs`;
  await esbuild.build({ entryPoints: [join(here, f)], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error',
    plugins: [{ name: 'v', setup(b) { b.onResolve({ filter: /^vitest$/ }, () => ({ path: join(here, 'vitest-shim.mjs') })); } }], external: ['node:*'] });
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', out], { encoding: 'utf8' });
  process.stdout.write(r.stdout.split('\n').filter((l) => /✔|✖|ℹ (tests|pass|fail)|Error|expected/.test(l)).join('\n') + '\n');
  if (r.status !== 0) gagal++;
}
process.exit(gagal ? 1 : 0);
