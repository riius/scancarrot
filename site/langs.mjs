// Builds the translated copies of every page (/es/, /pt/, /de/) from the finished English pages,
// and fills in what all four languages share: the header language menu, the hreflang tags and
// the runtime dictionary for text the scripts write while the page runs.
import fs from 'node:fs';
import path from 'node:path';
import { translate } from './i18n.mjs';

export const LANGS = [
  { code: 'en', dir: '', hreflang: 'en', name: 'English', short: 'EN' },
  { code: 'es', dir: 'es', hreflang: 'es', name: 'Español', short: 'ES' },
  { code: 'pt', dir: 'pt', hreflang: 'pt-BR', name: 'Português', short: 'PT' },
  { code: 'de', dir: 'de', hreflang: 'de', name: 'Deutsch', short: 'DE' }
];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Where a page of a given language is served, as a path from the site root ('' for the home page).
const servedPath = (page, L) => (L.dir ? L.dir + '/' : '') + page;
const outFile = (out, L) => (L.dir ? L.dir + '/' : '') + out;

// A link from one built file to another: an absolute clean URL on the site, a relative .html path in the sample.
function link(fromOut, toOut, toServed, ARTIFACT) {
  if (!ARTIFACT) return '/' + toServed;
  return path.posix.relative(path.posix.dirname(fromOut), toOut) || path.posix.basename(toOut);
}

function menu(p, L, ARTIFACT, live) {
  const fromOut = outFile(p.out, L);
  const items = live.map(o => {
    const href = link(fromOut, outFile(p.out, o), servedPath(p.page === '404' ? '' : p.page, o), ARTIFACT);
    const cur = o.code === L.code ? ' aria-current="true"' : '';
    return `<li><a href="${esc(href)}" hreflang="${o.hreflang}" lang="${o.hreflang}" data-lang="${o.code}"${cur}>${o.name}</a></li>`;
  }).join('');
  return `<details class="langmenu" translate="no"><summary aria-label="${esc(L.menuLabel || 'Language')}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg><span>${L.short}</span></summary><ul>${items}</ul></details>`;
}

function hreflangTags(p, BASE, live) {
  if (p.page === '404') return '';
  const url = L => BASE + '/' + servedPath(p.page, L);
  if (live.length < 2) return '';
  return live.map(L => `<link rel="alternate" hreflang="${L.hreflang}" href="${esc(url(L))}">`).join('') +
    `<link rel="alternate" hreflang="x-default" href="${esc(url(LANGS[0]))}">`;
}

// Point shared files (assets, favicon) one folder up from a language folder; keep page links
// relative, since each language folder repeats the English layout exactly.
function relink(html, L, ARTIFACT, BASE) {
  html = html.replace(/(\s(?:href|src)=")((?:\.\.\/)*)(assets\/|favicon\.svg)/g, (m, a, up, rest) => a + '../' + up + rest);
  // the English 404 links absolutely (it is served at any path); keep those inside the language
  html = html.replace(/(\shref=")\/(?!\/|assets\/|favicon\.svg|es\/|pt\/|de\/)/g, `$1/${L.dir}/`);
  // canonical and og:url point at this language's address
  html = html.replace(/(<link rel="canonical" href=")([^"]+)"/, (m, a, u) => a + u.replace(BASE + '/', BASE + '/' + L.dir + '/') + '"');
  html = html.replace(/(<meta property="og:url" content=")([^"]+)"/, (m, a, u) => a + u.replace(BASE + '/', BASE + '/' + L.dir + '/') + '"');
  html = html.replace('<html lang="en">', `<html lang="${L.hreflang}">`);
  html = html.replace(/(window\.SITE=\{[^<]*?)\}<\/script>/, `$1,"lang":"${L.code}"}</script>`);
  return html;
}

export function localize(pages, { OUT, BASE, ARTIFACT, ROOT }) {
  const dir = path.join(ROOT, 'site/i18n');
  const result = [];
  const report = [];
  // only languages with a dictionary are built and offered; English is filled in last, from the
  // untouched English page every translation was made from
  const live = LANGS.filter(L => !L.dir || fs.existsSync(path.join(dir, L.code + '.json')));
  const source = new Map(pages.map(p => [p, p.html]));
  for (const L of [...live.slice(1), live[0]]) {
    let dict = null, js = null;
    if (L.dir) {
      const f = path.join(dir, L.code + '.json');
      if (!fs.existsSync(f)) continue;
      dict = JSON.parse(fs.readFileSync(f, 'utf8'));
      L.menuLabel = dict['Language'] || 'Language';
      const jf = path.join(dir, L.code + '.js.json');
      js = fs.existsSync(jf) ? JSON.parse(fs.readFileSync(jf, 'utf8')) : { d: {}, p: [] };
      // runtime dictionary: page text too, so text the scripts copy from the page still matches
      const runtime = { lang: L.code, d: { ...js.d }, p: js.p || [] };
      fs.mkdirSync(path.join(OUT, 'assets/i18n'), { recursive: true });
      fs.writeFileSync(path.join(OUT, 'assets/i18n', L.code + '.js'), 'window.I18N=' + JSON.stringify(runtime) + ';');
    }
    const missing = new Set();
    for (const p of pages) {
      let html = source.get(p);
      if (dict) {
        const t = translate(html, dict);
        t.missing.forEach(m => missing.add(m));
        html = relink(t.html, L, ARTIFACT, BASE);
        const up = '../'.repeat(outFile(p.out, L).split('/').length - 1);
        const src = p.page === '404' && !ARTIFACT ? `/assets/i18n/${L.code}.js` : `${up}assets/i18n/${L.code}.js`;
        html = html.replace('<!--I18NJS-->', `<script src="${src}" defer></script>`);
      } else {
        html = html.replace('<!--I18NJS-->', '').replace(/(window\.SITE=\{[^<]*?)\}<\/script>/, `$1,"lang":"en"}</script>`);
      }
      html = html.replace('<!--HREFLANG-->', hreflangTags(p, BASE, live)).replace('<!--LANGMENU-->', live.length > 1 ? menu(p, L, ARTIFACT, live) : '');
      if (dict) result.push({ ...p, out: outFile(p.out, L), page: servedPath(p.page, L), html, lang: L.code });
      else p.html = html;
    }
    if (dict) report.push(`${L.code}: ${missing.size} untranslated`);
    if (dict && missing.size) fs.writeFileSync(path.join(dir, `missing-${L.code}.json`), JSON.stringify([...missing], null, 1));
    else if (dict) fs.rmSync(path.join(dir, `missing-${L.code}.json`), { force: true });
  }
  if (report.length) console.log('Languages: ' + report.join(', '));
  return result;
}

// Sitemap with every language version of each page, each listing its alternates.
export function sitemap(pages, { BASE, ROOT, today, abs }) {
  const dir = path.join(ROOT, 'site/i18n');
  const live = LANGS.filter(L => !L.dir || fs.existsSync(path.join(dir, L.code + '.json')));
  const url = (p, L) => p.page === '' ? BASE + '/' + (L.dir ? L.dir + '/' : '') : (L.dir ? BASE + '/' + servedPath(p.page, L) : abs(p.page));
  const rows = [];
  for (const p of pages.filter(p => p.priority)) {
    const alt = live.length > 1 ? live.map(L => `<xhtml:link rel="alternate" hreflang="${L.hreflang}" href="${esc(url(p, L))}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(url(p, LANGS[0]))}"/>` : '';
    for (const L of live) rows.push(`  <url><loc>${esc(url(p, L))}</loc><lastmod>${today}</lastmod><priority>${p.priority}</priority>${alt}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`;
}
