import fs from 'node:fs'; import path from 'node:path';
import { strings } from './i18n.mjs';
const order = ['index.html', 'pledge.html', '404.html', ...fs.readdirSync('public/qr').sort().map(f => 'qr/' + f)];
const seen = new Set(), list = [];
for (const f of order) for (const s of strings(fs.readFileSync(path.join('public', f), 'utf8'))) if (!seen.has(s)) { seen.add(s); list.push(s); }
const js = JSON.parse(fs.readFileSync('/tmp/js-keys.json', 'utf8'));
const jsStart = list.length;
for (const s of [...js.exact, ...js.patterns]) if (!seen.has(s)) { seen.add(s); list.push(s); }
fs.writeFileSync('site/i18n/keys.json', JSON.stringify({ list, js: [...js.exact, ...js.patterns] }, null, 1));
const words = s => s.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
const chunks = []; let cur = [], w = 0;
for (const s of list) { cur.push(s); w += words(s); if (w > 950) { chunks.push(cur); cur = []; w = 0; } }
if (cur.length) chunks.push(cur);
fs.rmSync('/tmp/tr', { recursive: true, force: true }); fs.mkdirSync('/tmp/tr');
let start = 0;
chunks.forEach((c, i) => { fs.writeFileSync(`/tmp/tr/c${String(i).padStart(2, '0')}.json`, JSON.stringify(c, null, 0).replace(/","/g, '",\n"')); start += c.length; });
console.log('strings', list.length, 'js-only', list.length - jsStart, 'chunks', chunks.length, chunks.map(c => c.length).join(' '));
