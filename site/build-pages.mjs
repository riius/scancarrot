// Builds dist-pages/: the folder (or zip) you drag into Cloudflare Pages → Upload assets.
import { readFileSync, rmSync, cpSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const toml = readFileSync(join(root, 'wrangler.toml'), 'utf8');
const vars = {};
const block = toml.split(/^\[vars\]\s*$/m)[1].split(/^\[/m)[0];
for (const line of block.split('\n')) {
  const m = line.match(/^([A-Z_]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/);
  if (m) vars[m[1]] = m[2] !== undefined ? m[2] : m[3];
}
execSync('node site/build.mjs', { cwd: root, stdio: 'inherit', env: { ...process.env, BASE_URL: vars.BASE_URL } });
const out = join(root, 'dist-pages');
rmSync(out, { recursive: true, force: true });
cpSync(join(root, 'public'), out, { recursive: true });
const tmp = join(root, 'site', '.pages-entry.tmp.js');
writeFileSync(tmp, readFileSync(join(root, 'site', 'pages-entry.js'), 'utf8').replace('__DEFAULTS__', JSON.stringify(vars)));
try { execSync('npx esbuild site/.pages-entry.tmp.js --bundle --format=esm --platform=neutral --target=es2022 --minify --outfile=dist-pages/_worker.js', { cwd: root, stdio: 'inherit' }); }
finally { rmSync(tmp, { force: true }); }
let files = 0, big = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f), s = statSync(p); if (s.isDirectory()) walk(p); else { files++; if (s.size > 25 * 1024 * 1024) big.push(f); } } })(out);
console.log(`dist-pages ready: ${files} files${big.length ? ', TOO BIG: ' + big : ''} (limit 1000 files, 25 MiB each)`);
