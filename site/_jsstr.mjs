import fs from 'node:fs';
import { units, norm } from './i18n.mjs';
const files = ['app', 'generator', 'tools', 'api'].map(f => `public/assets/${f}.js`);
const exact = new Set(), patterns = new Set();
const CODE = /^(?:[a-z0-9_$-]+|[#.\[:][^\s]*|[a-z-]+(?: [a-z-]+)+|.*\.(?:js|css|svg|png|pdf|zip|csv|vcf|eps|webp|jpg|html)|[a-z]+\/[a-z0-9.+-]+|https?:.*|data:.*|M[\d .,-].*|\s*)$/;
function add(s) {
  s = norm(s);
  if (!s || !/\p{L}{2,}/u.test(s.replace(/\{\d+\}/g, ''))) return;
  if (CODE.test(s)) return;
  if (/[;{}()=]\s*$|=>|\bfunction\b|\bconst\b|querySelector|\.(?:map|join|filter)\(/.test(s.replace(/\{\d+\}/g, ''))) return;
  (/\{\d+\}/.test(s) ? patterns : exact).add(s);
}
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  // template literals (with ${} at any depth flattened to {n}) and quoted strings
  const re = /`((?:\\[\s\S]|\$\{(?:[^{}]|\{[^{}]*\})*\}|[^`\\])*)`|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"/g;
  let m;
  while ((m = re.exec(src))) {
    let s = m[1] ?? m[2] ?? m[3];
    let n = 0;
    s = s.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, () => `{${n++}}`).replace(/\\n/g, ' ').replace(/\\(['"`])/g, '$1');
    if (/<[a-z][^>]*>/i.test(s)) {
      for (const u of units('<body>' + s + '</body>')) if (u.text) add(u.text);
    } else add(s);
  }
}
const out = { exact: [...exact], patterns: [...patterns] };
fs.writeFileSync('/tmp/js-keys.json', JSON.stringify(out, null, 1));
console.log('exact', out.exact.length, 'patterns', out.patterns.length);
