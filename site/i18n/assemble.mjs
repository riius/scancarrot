// Joins the translated batches (site/i18n/src/<lang>/cNN.json, one array per batch, in the same
// order as site/i18n/src/en/cNN.json) into site/i18n/<lang>.json (page text) and
// site/i18n/<lang>.js.json (text the scripts write). Refuses a batch whose markup, links or
// placeholders differ from the English.
import fs from 'node:fs'; import path from 'node:path';
const dir = path.dirname(new URL(import.meta.url).pathname);
const keys = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8'));
const jsKeys = new Set(keys.js);
const tags = s => (s.match(/<\/?[a-z][^>]*>/gi) || []).map(t => t.replace(/\s(?:title|aria-label|alt)="[^"]*"/g, '')).sort().join('|');
const holes = s => [...new Set(s.replace(/\{(\d+)\|[^|}]*\|[^}]*\}/g, '{$1}').match(/\{\d+\}/g) || [])].sort().join('|');
const adir = path.join(dir, '../../public/assets');
const jsSrc = fs.readdirSync(adir).filter(f => f.endsWith('.js') && !f.endsWith('.min.js')).map(f => fs.readFileSync(path.join(adir, f), 'utf8')).join('\n');
let bad = 0;
for (const lang of ['es', 'pt', 'de']) {
  const ld = path.join(dir, 'src/tr');
  const dict = {}, js = { d: {}, p: [] };
  let n = 0;
  for (const f of fs.readdirSync(path.join(dir, 'src/en')).sort()) {
    const tf = path.join(ld, f);
    if (!fs.existsSync(tf)) continue;
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'src/en', f), 'utf8'));
    const tr = JSON.parse(fs.readFileSync(tf, 'utf8'))[lang] || [];
    if (tr.length !== en.length) { console.log(`${lang}/${f}: ${tr.length} lines for ${en.length}`); bad++; continue; }
    en.forEach((e, i) => {
      const t = tr[i];
      if (typeof t !== 'string' || !t.trim()) { console.log(`${lang}/${f} #${i}: empty`); bad++; return; }
      if (tags(e) !== tags(t)) { console.log(`${lang}/${f} #${i}: markup differs\n  en: ${e}\n  ${lang}: ${t}`); bad++; return; }
      if (holes(e) !== holes(t)) { console.log(`${lang}/${f} #${i}: placeholders differ\n  en: ${e}\n  ${lang}: ${t}`); bad++; return; }
      dict[e] = t; n++;
      if (jsKeys.has(e) && t !== e) /\{\d+\}/.test(e) ? js.p.push([e, t]) : (js.d[e] = t);
    });
  }
  // page text the scripts reuse (labels the generator and dashboard write back in)
  for (const [e, t] of Object.entries(dict)) if (t !== e && !js.d[e] && !/[<{]/.test(e) && e.length > 2 && jsSrc.includes(e)) js.d[e] = t;
  fs.writeFileSync(path.join(dir, lang + '.json'), JSON.stringify(dict));
  fs.writeFileSync(path.join(dir, lang + '.js.json'), JSON.stringify(js));
  console.log(`${lang}: ${n} of ${keys.list.length} strings, ${Object.keys(js.d).length} script lines, ${js.p.length} script patterns`);
}
process.exitCode = bad ? 1 : 0;
